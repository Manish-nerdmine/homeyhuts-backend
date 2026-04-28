import { Type } from 'class-transformer';
import { IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';

export class GetPropertyManagePriceDto {
  @IsNumber()
  @IsNotEmpty()
  @Type(() => Number)
  propertySerialId: number;

  @IsString()
  @IsNotEmpty()
  @IsOptional()
  from?: string;

  @IsString()
  @IsNotEmpty()
  @IsOptional()
  to?: string;
}


export class GetPropertyOccupancyDto {
  @IsString()
  @IsOptional()
  search?: string;

  @IsString()
  occupancyRules: string;

  @IsString()
  serviceType: string;

  @IsString()
  @IsOptional()
  occupancyOp?: string;

  @IsString()
  selectedDays: string;

  @IsString()
  from: string;

  @IsString()
  to: string;

  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  page?: number = 1;

  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  pageSize?: number = 10;
}
