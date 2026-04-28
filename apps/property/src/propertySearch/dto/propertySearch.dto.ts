import { Type } from 'class-transformer';
import {
  IsDate,
  IsLatitude,
  IsLongitude,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
} from 'class-validator';

export class PropertySearchDto {
  @IsNumber()
  @IsNotEmpty()
  @Type(() => Number)
  page: number;

  @IsNumber()
  @IsNotEmpty()
  @Type(() => Number)
  pageSize: number;

  @Type(() => Number)
  @IsLatitude()
  @IsNotEmpty()
  neLat: number;

  @Type(() => Number)
  @IsLongitude()
  @IsNotEmpty()
  neLng: number;

  @Type(() => Number)
  @IsLatitude()
  @IsNotEmpty()
  swLat: number;

  @Type(() => Number)
  @IsLongitude()
  @IsNotEmpty()
  swLng: number;

  @IsString()
  @IsOptional()
  @Type(() => String)
  extendSearch?: string;

  @IsDate()
  @IsOptional()
  @Type(() => Date)
  checkIn?: string;

  @IsDate()
  @IsOptional()
  @Type(() => Date)
  checkOut?: string;

  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  beds?: number;

  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  bedRooms?: number;

  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  bathRooms?: number;

  @IsString()
  @IsOptional()
  @Type(() => String)
  propertyType?: string;

  @IsString()
  @IsOptional()
  @Type(() => String)
  propertyUnique?: string;

  @IsString()
  @IsOptional()
  @Type(() => String)
  discounts?: string;

  @IsString()
  @IsOptional()
  @Type(() => String)
  hotPrice?: string;

  @IsString()
  @IsOptional()
  @Type(() => String)
  specialGateway?: string;

  @IsOptional()
  @IsString()
  typeOfPlace?: string;

  @IsString()
  @IsOptional()
  @Type(() => String)
  amenities?: string;

  @IsString()
  @IsOptional()
  @Type(() => String)
  houseRules?: string;

  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  priceMax?: number;

  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  priceMin?: number;

  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  adults?: number;

  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  children?: number;

  @IsString()
  @IsOptional()
  @Type(() => String)
  sortBy?: string;

  @IsString()
  @Type(() => String)
  searchType?: string;

  @IsString()
  @IsOptional()
  propertySerialId?: string;
}
