import { FilterQuery, Model } from 'mongoose';
import { PaginationQueryDto } from '../dto/pagination-query.dto';
import { PaginatedResponse } from '../interfaces/paginated-response.interface';

export async function paginateDocuments<T>(
  model: Model<any>,
  query: PaginationQueryDto,
  filter: FilterQuery<any>,
  populate: string[] = [],
): Promise<PaginatedResponse<T>> {
  const page = query.page ?? 1;
  const limit = query.limit ?? 10;
  const skip = (page - 1) * limit;
  const sortOrder = query.sortOrder.toLowerCase() === 'asc' ? 1 : -1;
  const sortBy = query.sortBy ?? 'createdAt';

  let mongooseQuery = model
    .find(filter)
    .sort({ [sortBy]: sortOrder })
    .skip(skip)
    .limit(limit);

  for (const field of populate) {
    mongooseQuery = mongooseQuery.populate(field);
  }

  const [data, total] = await Promise.all([
    mongooseQuery.exec(),
    model.countDocuments(filter).exec(),
  ]);

  return {
    data,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
      sortBy,
      sortOrder: sortOrder === 1 ? 'asc' : 'desc',
    },
  };
}
