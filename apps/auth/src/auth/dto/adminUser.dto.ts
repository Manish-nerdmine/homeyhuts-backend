import { Transform } from 'class-transformer';
import { IsEmail, IsMongoId, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { Types } from 'mongoose';

export class CreateAdminUserDto {
  @IsNotEmpty()
  @IsString()
  @IsMongoId()
  userType: Types.ObjectId;

  @IsNotEmpty()
  @IsString()
  @IsMongoId()
  userSubType: Types.ObjectId;

  @IsNotEmpty()
  @IsString()
  firstName: string;

  @IsNotEmpty()
  @IsString()
  lastName: string;

  @IsOptional()
  @IsString()
  phone: string;

  @IsNotEmpty()
  @IsEmail()
  @Transform(({ value }) => (value ? value?.toLowerCase() : value))
  email: string;

  @IsNotEmpty()
  @IsString()
  employeeId: string;
}
