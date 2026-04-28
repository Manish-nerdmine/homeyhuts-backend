import {
  IsDateString,
  IsEmail,
  IsNotEmpty,
  IsNotEmptyObject,
  IsObject,
  IsOptional,
  IsString,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Types } from 'mongoose';
import { Transform, Type } from 'class-transformer';
import { UserProfileImageDto } from './createUserProfileImage.dto';

export class UpdateUserProfileDetailDto {
  @IsString()
  @IsNotEmpty()
  firstName: string;

  @IsString()
  @IsOptional()
  middleName?: string;

  @IsString()
  @IsOptional()
  lastName?: string;

  @IsString()
  @ValidateIf((o) => o.phone)
  @IsNotEmpty()
  countryCode?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  @IsEmail()
  @Transform(({ value }) => (value ? value?.toLowerCase() : value))
  email?: string;

  @ValidateIf((o) => o.dateOfBirth === '')
  @IsDateString()
  @IsNotEmpty()
  dateOfBirth?: Date;

  @IsString()
  @IsOptional()
  preferredName?: string;

  @IsString()
  @IsOptional()
  profession?: string;

  @IsString()
  @IsOptional()
  hobbies?: string;

  @IsString()
  @IsOptional()
  pets?: string;

  @IsString()
  @IsOptional()
  school?: string;

  @IsString()
  @IsOptional()
  language?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  addressOne?: string;

  @IsString()
  @IsOptional()
  addressTwo?: string;

  @IsString()
  @IsOptional()
  country?: Types.ObjectId;

  @IsOptional()
  @IsString()
  state?: Types.ObjectId;

  @IsString()
  @IsOptional()
  city?: string;

  @IsString()
  @IsOptional()
  pincode?: string;

  @IsNotEmptyObject()
  @IsObject()
  @ValidateNested()
  @IsOptional()
  @Type(() => UserProfileImageDto)
  profileImage?: UserProfileImageDto;
}
