import { IsString, IsMongoId, IsNotEmpty, IsOptional } from 'class-validator';
import { Types } from 'mongoose';

export class AddCategoryDto {
  @IsOptional()
  @IsString()
  propertyCategoryId?: Types.ObjectId;
}
