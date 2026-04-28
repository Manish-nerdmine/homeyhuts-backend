import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsArray,
  ValidateNested,
  IsNumber,
  MaxLength,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PropertyCurrentSteps, PropertyFileType, PropertyStatusType } from '@app/common';

export class CreatePropertyFileDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsEnum(PropertyFileType)
  @IsNotEmpty()
  type: PropertyFileType;

  @IsString()
  @IsOptional()
  extension?: string;

  @IsString()
  @IsNotEmpty()
  fileUrl: string;

  @IsString()
  @IsOptional()
  // @MaxLength(50)
  captions?: string;

  @IsNumber()
  @IsNotEmpty()
  fileOrder: number;
}

export class CreatePropertyFileArrayDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreatePropertyFileDto)
  fileList: CreatePropertyFileDto[];

  @IsNumber()
  @IsNotEmpty()
  @Type(() => Number)
  propertySerialId: number;

  @IsOptional()
  @IsNotEmpty()
  @IsEnum(PropertyCurrentSteps)
  propertyCurrentStep: PropertyCurrentSteps;

  @IsOptional()
  @IsNotEmpty()
  @IsEnum(PropertyStatusType)
  propertyStatus?: PropertyStatusType;
}
