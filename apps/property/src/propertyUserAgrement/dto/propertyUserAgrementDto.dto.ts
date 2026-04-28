import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsOptional, IsString, IsEnum } from 'class-validator';
import { PropertyUserAgrmentType } from '@app/common';
export class PropertyUserAgrmentDto {
  @IsString()
  @IsNotEmpty()
  firstName: string;

  @IsString()
  @IsOptional()
  lastName?: string;

  @IsEmail()
  @IsNotEmpty()
  @Transform(({ value }) => value.toLowerCase())
  email: string;

  @IsString()
  @IsNotEmpty()
  phone: string;

  @IsString()
  @IsNotEmpty()
  countryCode: string;

  @IsString()
  @IsNotEmpty()
  propertyAddress: string;

  @IsString()
  @IsNotEmpty()
  serviceType: string;

  @IsEnum(PropertyUserAgrmentType)
  type: PropertyUserAgrmentType;

  @IsString()
  @IsOptional()
  homestayAddress?: string;

  @IsString()
  @IsOptional()
  propertyName?: string;
}
