import { Type } from 'class-transformer';
import { IsString, IsEnum, IsNotEmpty, IsNumber } from 'class-validator';
import { PropertyCurrentSteps } from '@app/common';

export class PropertyVerificationReasonDto {
  @IsNumber()
  @IsNotEmpty()
  @Type(() => Number)
  propertySerialId: number;

  @IsString()
  @IsNotEmpty()
  reason?: string;

  @IsNotEmpty()
  @IsEnum(PropertyCurrentSteps)
  propertyCurrentStep: PropertyCurrentSteps;
}
