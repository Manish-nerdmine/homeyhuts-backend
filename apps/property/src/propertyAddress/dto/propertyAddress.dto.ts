import { PropertyCurrentSteps, PropertyStatusType } from '@app/common';
import { Type } from 'class-transformer';
import {
  IsOptional,
  IsString,
  IsBoolean,
  IsMongoId,
  IsNotEmpty,
  IsEnum,
  IsNumber,
} from 'class-validator';
import { Types } from 'mongoose';

export class PropertyAddressDto {
  @IsNotEmpty()
  @IsString()
  address: string;

  @IsNotEmpty()
  @IsString()
  latitude: string;

  @IsNotEmpty()
  @IsString()
  longitude: string;

  @IsString()
  @IsOptional()
  landmark?: string;

  @IsString()
  @IsMongoId()
  @IsNotEmpty()
  country: Types.ObjectId;

  @IsString()
  @IsMongoId()
  @IsNotEmpty()
  state: Types.ObjectId;

  @IsString()
  @IsNotEmpty()
  city: string;

  @IsString()
  @IsOptional()
  googleCity?: string;

  @IsString()
  @IsNotEmpty()
  pincode: string;

  @IsBoolean()
  @IsOptional()
  IsShowLocation?: boolean;

  @IsNotEmpty()
  @IsEnum(PropertyCurrentSteps)
  propertyCurrentStep: PropertyCurrentSteps;

  @IsOptional()
  @IsEnum(PropertyStatusType)
  propertyStatus?: PropertyStatusType;

  @IsNumber()
  @IsNotEmpty()
  @Type(() => Number)
  propertySerialId: number;

  @IsOptional()
  @IsString()
  googleurl? :string;
}
