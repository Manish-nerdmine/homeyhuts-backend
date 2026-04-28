import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEmail,
  IsMobilePhone,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateIf,
} from 'class-validator';

export class UpdateUserProfileDto {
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
  @IsNotEmpty()
  countryCode: string;

  @IsString()
  @IsNotEmpty()
  @IsMobilePhone()
  phone: string;

  @IsEmail()
  @IsNotEmpty()
  @Transform(({ value }) => (value ? value?.toLowerCase() : value))
  email: string;

  @ValidateIf((o) => o.dateOfBirth === '')
  @IsDateString()
  @IsNotEmpty()
  dateOfBirth?: Date;

  @IsString()
  @IsOptional()
  profession: string;

  @IsString()
  @IsOptional()
  hobbies: string;

  @IsString()
  @IsOptional()
  pets: string;

  @IsString()
  @IsOptional()
  school: string;

  @IsString()
  @IsOptional()
  language: string;

  @IsString()
  @IsOptional()
  description: string;
}
