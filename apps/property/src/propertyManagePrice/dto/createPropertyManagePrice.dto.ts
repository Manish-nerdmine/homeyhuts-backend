import { Types } from 'mongoose';
import { Type } from 'class-transformer';
import { IsArray, IsDateString, IsNotEmpty, IsNumber, IsString, IsOptional } from 'class-validator';

export class CreatePropertyManagePriceDto {
  @IsNotEmpty()
  price: Types.Decimal128;

  @IsArray()
  @IsNotEmpty()
  dates: Date[];

  @IsNumber()
  @IsNotEmpty()
  @Type(() => Number)
  propertySerialId: number;
}


 class GetPropertyOccupancyDto {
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

export class UpdatePriceByPercentageDto {
  @IsNotEmpty()
  @IsDateString()
  fromDate: Date;

  @IsNotEmpty()
  @IsDateString()
  toDate: Date;

  @IsArray()
  @IsNotEmpty()
  selectedDays: string[];

  @IsArray()
  @IsNotEmpty()
  propertyIds: string[];

  @IsNotEmpty()
  @IsString()
  type: string;

  @IsNotEmpty()
  @IsNumber()
  value: number;

  @IsOptional()
  @Type(() => GetPropertyOccupancyDto)
  filter?: GetPropertyOccupancyDto;
}
