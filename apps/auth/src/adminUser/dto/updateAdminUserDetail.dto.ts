import { Transform } from 'class-transformer';
import { IsEmail, IsMobilePhone, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { Types } from 'mongoose';

export class UpdateAdminUserDetailDto {
  @IsString()
  @IsNotEmpty()
  firstName: string;

  @IsString()
  @IsOptional()
  middleName?: string;

  @IsString()
  @IsNotEmpty()
  lastName: string;

  @IsString()
  @IsOptional()
  countryCode?: string;

  @IsString()
  @IsOptional()
  @IsMobilePhone()
  phone: string;

  @IsEmail()
  @IsNotEmpty()
  @Transform(({ value }) => (value ? value?.toLowerCase() : value))
  email: string;

  @IsString()
  @IsNotEmpty()
  userSubType: Types.ObjectId;

  @IsOptional()
  @IsString()
  userType: Types.ObjectId;

  @IsString()
  @IsOptional()
  password?: string;
}
