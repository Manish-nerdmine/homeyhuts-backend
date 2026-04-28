import { PropertyCurrentSteps, PropertyStatusType } from '@app/common';
import { Type } from 'class-transformer';
import { IsNotEmpty, IsEnum, IsOptional, IsNumber } from 'class-validator';

export class UpdatePropertyCurrentStepDto {
  @IsNumber()
  @IsNotEmpty()
  @Type(() => Number)
  propertySerialId: number;

  @IsOptional()
  @IsNotEmpty()
  @IsEnum(PropertyCurrentSteps)
  propertyCurrentStep: PropertyCurrentSteps;

  @IsOptional()
  @IsEnum(PropertyStatusType)
  propertyStatus?: PropertyStatusType;
}
