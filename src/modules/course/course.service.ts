import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import {
  ClientSession,
  Connection,
  FilterQuery,
  Model,
  Types,
} from 'mongoose';
import { paginateDocuments } from 'src/common/utils/pagination.util';
import {
  Category,
  CategoryDocument,
} from '../category/schemas/category.schema';
import { SubCategoryService } from '../sub-category/sub-category.service';
import { CourseQueryDto } from './dto/course-query.dto';
import { CreateCourseDto } from './dto/create-course.dto';
import { UpdateCourseDto } from './dto/update-course.dto';
import { Course, CourseDocument } from './schemas/course.schema';

@Injectable()
export class CourseService {
  constructor(
    @InjectModel(Course.name)
    private readonly courseModel: Model<CourseDocument>,
    @InjectModel(Category.name)
    private readonly categoryModel: Model<CategoryDocument>,
    @InjectConnection() private readonly connection: Connection,
    private readonly subCategoryService: SubCategoryService,
  ) {}

  async create(createCourseDto: CreateCourseDto): Promise<CourseDocument> {
    const session = await this.connection.startSession();

    try {
      let createdCourseId = '';

      await session.withTransaction(async () => {
        await this.ensureTitleUnique(createCourseDto.title, undefined, session);
        await this.validateCourseRelations(
          createCourseDto.categories,
          createCourseDto.subCategories,
          session,
        );

        const created = await this.courseModel.create(
          [
            {
              ...createCourseDto,
              categories: createCourseDto.categories.map(
                (id) => new Types.ObjectId(id),
              ),
              subCategories: createCourseDto.subCategories.map(
                (id) => new Types.ObjectId(id),
              ),
            },
          ],
          { session },
        );

        createdCourseId = created[0]._id.toString();
      });

      if (!createdCourseId) {
        throw new NotFoundException('Course could not be created');
      }

      return this.findOne(createdCourseId);
    } finally {
      await session.endSession();
    }
  }

  async findAll(query: CourseQueryDto) {
    const filter: FilterQuery<CourseDocument> = {};

    if (query.search) {
      filter.$or = [
        { title: { $regex: query.search, $options: 'i' } },
        { description: { $regex: query.search, $options: 'i' } },
      ];
    }

    if (query.categoryIds?.length) {
      filter.categories = {
        $all: query.categoryIds.map((id) => new Types.ObjectId(id)),
      };
    }

    if (query.subCategoryIds?.length) {
      filter.subCategories = {
        $all: query.subCategoryIds.map((id) => new Types.ObjectId(id)),
      };
    }

    if (query.isDeleted !== undefined) {
      filter.isDeleted = query.isDeleted;
    } else {
      filter.isDeleted = false;
    }

    return paginateDocuments(this.courseModel, query, filter, [
      'categories',
      'subCategories',
    ]);
  }

  async findOne(id: string): Promise<CourseDocument> {
    const course = await this.courseModel
      .findById(id)
      .populate('categories')
      .populate('subCategories')
      .exec();

    if (!course || course.isDeleted) {
      throw new NotFoundException('Course not found');
    }

    return course;
  }

  async update(
    id: string,
    updateCourseDto: UpdateCourseDto,
  ): Promise<CourseDocument> {
    const session = await this.connection.startSession();

    try {
      await session.withTransaction(async () => {
        const currentCourse = await this.courseModel.findById(id).session(session).exec();

        if (!currentCourse || currentCourse.isDeleted) {
          throw new NotFoundException('Course not found');
        }

        if (updateCourseDto.title) {
          await this.ensureTitleUnique(updateCourseDto.title, id, session);
        }

        const categoryIds =
          updateCourseDto.categories ??
          currentCourse.categories.map((categoryId) => categoryId.toString());
        const subCategoryIds =
          updateCourseDto.subCategories ??
          currentCourse.subCategories.map((subCategoryId) => subCategoryId.toString());

        await this.validateCourseRelations(categoryIds, subCategoryIds, session);

        currentCourse.title = updateCourseDto.title ?? currentCourse.title;
        currentCourse.description =
          updateCourseDto.description ?? currentCourse.description;
        currentCourse.categories = categoryIds.map((value) => new Types.ObjectId(value));
        currentCourse.subCategories = subCategoryIds.map(
          (value) => new Types.ObjectId(value),
        );

        await currentCourse.save({ session });
      });

      return this.findOne(id);
    } finally {
      await session.endSession();
    }
  }

  async remove(id: string): Promise<{ message: string }> {
    const session = await this.connection.startSession();

    try {
      await session.withTransaction(async () => {
        const course = await this.courseModel.findById(id).session(session).exec();

        if (!course || course.isDeleted) {
          throw new NotFoundException('Course not found');
        }

        course.isDeleted = true;
        await course.save({ session });
      });

      return { message: 'Course deleted successfully' };
    } finally {
      await session.endSession();
    }
  }

  private async validateCourseRelations(
    categoryIds: string[],
    subCategoryIds: string[],
    session: ClientSession,
  ): Promise<void> {
    await this.validateCategories(categoryIds, session);

    if (!subCategoryIds.length) {
      return;
    }

    const subCategories = await this.subCategoryService.findActiveSubCategoriesByIds(
      subCategoryIds,
      session,
    );

    if (subCategories.length !== [...new Set(subCategoryIds)].length) {
      throw new NotFoundException('One or more subcategories were not found');
    }

    const categoryIdSet = new Set(categoryIds);

    for (const subCategory of subCategories) {
      if (!categoryIdSet.has(subCategory.category.toString())) {
        throw new ConflictException(
          'All selected subcategories must belong to the selected categories',
        );
      }
    }
  }

  private async validateCategories(
    categoryIds: string[],
    session: ClientSession,
  ): Promise<void> {
    const uniqueIds = [...new Set(categoryIds)];
    const count = await this.categoryModel
      .countDocuments({
        _id: { $in: uniqueIds.map((id) => new Types.ObjectId(id)) },
        isDeleted: false,
      })
      .session(session)
      .exec();

    if (count !== uniqueIds.length) {
      throw new NotFoundException('One or more categories were not found');
    }
  }

  private async ensureTitleUnique(
    title: string,
    ignoreId?: string,
    session?: ClientSession,
  ): Promise<void> {
    const filter: FilterQuery<CourseDocument> = {
      title: new RegExp(`^${escapeRegex(title)}$`, 'i'),
      isDeleted: false,
    };

    if (ignoreId) {
      filter._id = { $ne: new Types.ObjectId(ignoreId) };
    }

    const query = this.courseModel.findOne(filter);
    if (session) {
      query.session(session);
    }

    const existing = await query.exec();
    if (existing) {
      throw new ConflictException('Course title already exists');
    }
  }
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
