import { IsEmail, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { Transform } from 'class-transformer';
import { Types } from 'mongoose';
export class UserEmailUpdateDto {
  @IsString()
  @IsNotEmpty()
  _id: Types.ObjectId;

  @IsNotEmpty()
  @IsString()
  @IsEmail()
  @Transform(({ value }) => (value ? value?.toLowerCase() : value))
  email: string;

  @IsOptional()
  @IsString()
  otp?: string;
}
