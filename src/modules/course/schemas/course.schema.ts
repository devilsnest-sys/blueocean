import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { Category } from '../../category/schemas/category.schema';
import { SubCategory } from '../../sub-category/schemas/sub-category.schema';

export type CourseDocument = HydratedDocument<Course>;

@Schema({ timestamps: true, versionKey: false })
export class Course {
  @Prop({ required: true, trim: true })
  title!: string;

  @Prop({ trim: true })
  description?: string;

  @Prop({ type: [{ type: Types.ObjectId, ref: Category.name }], default: [] })
  categories!: Types.ObjectId[];

  @Prop({ type: [{ type: Types.ObjectId, ref: SubCategory.name }], default: [] })
  subCategories!: Types.ObjectId[];

  @Prop({ default: false, index: true })
  isDeleted!: boolean;
}

export const CourseSchema = SchemaFactory.createForClass(Course);

CourseSchema.index({ title: 'text', description: 'text' });
