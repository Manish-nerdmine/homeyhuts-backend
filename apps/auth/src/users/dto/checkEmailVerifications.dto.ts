import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { Transform } from 'class-transformer';
import { Types } from 'mongoose';

export class CheckEmailforVerification {
  @IsString()
  @IsNotEmpty()
  @Transform(({ value }) => (value ? value?.toLowerCase() : value))
  email: string;

  @IsString()
  @IsOptional()
  _id?: Types.ObjectId;
}
