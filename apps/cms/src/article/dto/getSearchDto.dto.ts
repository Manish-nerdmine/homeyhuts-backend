import { IsMongoId, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { Types } from 'mongoose';

export class GetSearchByTitle {
  @IsString()
  @IsNotEmpty()
  page: number;

  @IsString()
  @IsNotEmpty()
  pageSize: number;

  @IsString()
  @IsOptional()
  search?: string;

  @IsNotEmpty()
  @IsString()
  @IsMongoId()
  articlesTypeId?: Types.ObjectId;
}
