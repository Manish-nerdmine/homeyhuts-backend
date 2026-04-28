import { IsString, IsOptional, IsNotEmpty } from 'class-validator';
import { Types } from 'mongoose';

export class UpdateWhatappContent {
  @IsOptional()
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  link: string;

  @IsOptional()
  @IsString()
  phone: string;

  @IsNotEmpty()
  @IsString()
  _id: Types.ObjectId;
}
