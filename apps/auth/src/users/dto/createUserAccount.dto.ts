import { Transform } from 'class-transformer';
import { IsEmail, IsMobilePhone, IsNotEmpty, IsString } from 'class-validator';
import { Types } from 'mongoose';

export class CreateUserAccountDto {
  @IsString()
  @IsNotEmpty()
  firstName: string;

  @IsString()
  @IsNotEmpty()
  lastName: string;

  @IsString()
  @IsNotEmpty()
  countryCode: string;

  @IsString()
  @IsNotEmpty()
  @IsMobilePhone()
  phone: string;

  @IsEmail()
  @Transform(({ value }) => (value ? value?.toLowerCase() : value))
  @IsNotEmpty()
  email: string;

  @IsString()
  @IsNotEmpty()
  userSubType: Types.ObjectId;

  @IsString()
  @IsNotEmpty()
  userType: Types.ObjectId;
}
