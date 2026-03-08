import { IsMongoId, IsOptional } from 'class-validator';
import { PaginationQueryDto } from 'src/common/dto/pagination-query.dto';

export class SubCategoryQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsMongoId()
  category?: string;
}
