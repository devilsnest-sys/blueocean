import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, FilterQuery, Model, Types } from 'mongoose';
import { paginateDocuments } from 'src/common/utils/pagination.util';
import { CategoryService } from '../category/category.service';
import { CreateSubCategoryDto } from './dto/create-sub-category.dto';
import { SubCategoryQueryDto } from './dto/sub-category-query.dto';
import { UpdateSubCategoryDto } from './dto/update-sub-category.dto';
import { SubCategory, SubCategoryDocument } from './schemas/sub-category.schema';

@Injectable()
export class SubCategoryService {
  constructor(
    @InjectModel(SubCategory.name)
    private readonly subCategoryModel: Model<SubCategoryDocument>,
    private readonly categoryService: CategoryService,
  ) {}

  async create(
    createSubCategoryDto: CreateSubCategoryDto,
  ): Promise<SubCategoryDocument> {
    await this.categoryService.findOne(createSubCategoryDto.category);
    await this.ensureNameUniqueWithinCategory(
      createSubCategoryDto.name,
      createSubCategoryDto.category,
    );

    return this.subCategoryModel.create({
      ...createSubCategoryDto,
      category: new Types.ObjectId(createSubCategoryDto.category),
    });
  }

  async findAll(query: SubCategoryQueryDto) {
    const filter: FilterQuery<SubCategoryDocument> = {};

    if (query.search) {
      filter.$or = [
        { name: { $regex: query.search, $options: 'i' } },
        { description: { $regex: query.search, $options: 'i' } },
      ];
    }

    if (query.category) {
      filter.category = new Types.ObjectId(query.category);
    }

    if (query.isDeleted !== undefined) {
      filter.isDeleted = query.isDeleted;
    } else {
      filter.isDeleted = false;
    }

    return paginateDocuments(this.subCategoryModel, query, filter, ['category']);
  }

  async findOne(id: string): Promise<SubCategoryDocument> {
    const subCategory = await this.subCategoryModel
      .findById(id)
      .populate('category')
      .exec();

    if (!subCategory || subCategory.isDeleted) {
      throw new NotFoundException('SubCategory not found');
    }

    return subCategory;
  }

  async update(
    id: string,
    updateSubCategoryDto: UpdateSubCategoryDto,
  ): Promise<SubCategoryDocument> {
    const current = await this.subCategoryModel.findById(id).exec();

    if (!current || current.isDeleted) {
      throw new NotFoundException('SubCategory not found');
    }

    const nextCategoryId = updateSubCategoryDto.category ?? current.category.toString();

    if (updateSubCategoryDto.category) {
      await this.categoryService.findOne(updateSubCategoryDto.category);
    }

    if (updateSubCategoryDto.name) {
      await this.ensureNameUniqueWithinCategory(
        updateSubCategoryDto.name,
        nextCategoryId,
        id,
      );
    }

    const updated = await this.subCategoryModel
      .findByIdAndUpdate(
        id,
        {
          ...updateSubCategoryDto,
          category: nextCategoryId ? new Types.ObjectId(nextCategoryId) : undefined,
        },
        {
          new: true,
          runValidators: true,
        },
      )
      .populate('category')
      .exec();

    if (!updated) {
      throw new NotFoundException('SubCategory not found');
    }

    return updated;
  }

  async remove(id: string): Promise<{ message: string }> {
    const subCategory = await this.subCategoryModel.findById(id).exec();
    if (!subCategory || subCategory.isDeleted) {
      throw new NotFoundException('SubCategory not found');
    }

    subCategory.isDeleted = true;
    await subCategory.save();

    return { message: 'SubCategory deleted successfully' };
  }

  async findActiveSubCategoriesByIds(
    subCategoryIds: string[],
    session?: ClientSession,
  ): Promise<Array<Pick<SubCategory, 'category'> & { _id: Types.ObjectId }>> {
    const uniqueIds = [...new Set(subCategoryIds)];
    const query = this.subCategoryModel
      .find(
        {
          _id: { $in: uniqueIds.map((id) => new Types.ObjectId(id)) },
          isDeleted: false,
        },
        { _id: 1, category: 1 },
      )
      .lean();

    if (session) {
      query.session(session);
    }

    return query.exec();
  }

  private async ensureNameUniqueWithinCategory(
    name: string,
    categoryId: string,
    ignoreId?: string,
  ): Promise<void> {
    const filter: FilterQuery<SubCategoryDocument> = {
      name: new RegExp(`^${escapeRegex(name)}$`, 'i'),
      category: new Types.ObjectId(categoryId),
      isDeleted: false,
    };

    if (ignoreId) {
      filter._id = { $ne: new Types.ObjectId(ignoreId) };
    }

    const existing = await this.subCategoryModel.findOne(filter).exec();
    if (existing) {
      throw new ConflictException(
        'SubCategory name already exists in the selected category',
      );
    }
  }
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
