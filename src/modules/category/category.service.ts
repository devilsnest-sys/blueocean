import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, Types } from 'mongoose';
import { paginateDocuments } from 'src/common/utils/pagination.util';
import { CategoryQueryDto } from './dto/category-query.dto';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { Category, CategoryDocument } from './schemas/category.schema';

@Injectable()
export class CategoryService {
  constructor(
    @InjectModel(Category.name)
    private readonly categoryModel: Model<CategoryDocument>,
  ) {}

  async create(createCategoryDto: CreateCategoryDto): Promise<CategoryDocument> {
    await this.ensureNameIsUnique(createCategoryDto.name);
    return this.categoryModel.create(createCategoryDto);
  }

  async findAll(query: CategoryQueryDto) {
    const filter: FilterQuery<CategoryDocument> = {};

    if (query.search) {
      filter.$or = [
        { name: { $regex: query.search, $options: 'i' } },
        { description: { $regex: query.search, $options: 'i' } },
      ];
    }

    if (query.isDeleted !== undefined) {
      filter.isDeleted = query.isDeleted;
    } else {
      filter.isDeleted = false;
    }

    return paginateDocuments(this.categoryModel, query, filter);
  }

  async findOne(id: string): Promise<CategoryDocument> {
    const category = await this.categoryModel.findById(id).exec();
    if (!category || category.isDeleted) {
      throw new NotFoundException('Category not found');
    }

    return category;
  }

  async update(
    id: string,
    updateCategoryDto: UpdateCategoryDto,
  ): Promise<CategoryDocument> {
    await this.findOne(id);

    if (updateCategoryDto.name) {
      await this.ensureNameIsUnique(updateCategoryDto.name, id);
    }

    const category = await this.categoryModel
      .findByIdAndUpdate(id, updateCategoryDto, { new: true, runValidators: true })
      .exec();

    if (!category) {
      throw new NotFoundException('Category not found');
    }

    return category;
  }

  async remove(id: string): Promise<{ message: string }> {
    const category = await this.findOne(id);
    category.isDeleted = true;
    await category.save();
    return { message: 'Category deleted successfully' };
  }

  async validateActiveCategories(categoryIds: string[]): Promise<void> {
    const uniqueIds = [...new Set(categoryIds)];

    const count = await this.categoryModel.countDocuments({
      _id: { $in: uniqueIds.map((id) => new Types.ObjectId(id)) },
      isDeleted: false,
    });

    if (count !== uniqueIds.length) {
      throw new NotFoundException('One or more categories were not found');
    }
  }

  async getCategorySubCategoryCounts(): Promise<
    Array<{
      _id: Types.ObjectId;
      name: string;
      description?: string;
      subCategoryCount: number;
    }>
  > {
    return this.categoryModel.aggregate([
      {
        $match: {
          isDeleted: false,
        },
      },
      {
        $lookup: {
          from: 'subcategories',
          let: { categoryId: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ['$category', '$$categoryId'] },
                    { $eq: ['$isDeleted', false] },
                  ],
                },
              },
            },
          ],
          as: 'subCategories',
        },
      },
      {
        $project: {
          name: 1,
          description: 1,
          subCategoryCount: { $size: '$subCategories' },
        },
      },
      {
        $sort: { name: 1 },
      },
    ]);
  }

  private async ensureNameIsUnique(name: string, ignoreId?: string): Promise<void> {
    const filter: FilterQuery<CategoryDocument> = {
      name: new RegExp(`^${escapeRegex(name)}$`, 'i'),
    };

    if (ignoreId) {
      filter._id = { $ne: new Types.ObjectId(ignoreId) };
    }

    const category = await this.categoryModel.findOne(filter).exec();
    if (category && !category.isDeleted) {
      throw new ConflictException('Category name already exists');
    }
  }
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
