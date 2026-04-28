import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDate,
  IsLatitude,
  IsLongitude,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
} from 'class-validator';

export class PropertySearchDto {
  @IsNumber()
  @IsNotEmpty()
  @Type(() => Number)
  page: number;

  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  @Max(100)
  @Transform(({ value }) => (value ? Math.min(value, 100) : value))
  pageSize: number = 16;

  @Type(() => Number)
  @IsOptional()
  @IsLatitude()
  neLat?: number;

  @Type(() => Number)
  @IsOptional()
  @IsLongitude()
  neLng?: number;

  @Type(() => Number)
  @IsOptional()
  @IsLatitude()
  swLat?: number;

  @Type(() => Number)
  @IsOptional()
  @IsLongitude()
  swLng?: number;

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
  guest?: number;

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
  @Type(() => String)
  placeType?: string;

  @Type(() => Number)
  @IsOptional()
  @IsLatitude()
  centerLat?: number;

  @Type(() => Number)
  @IsOptional()
  @IsLongitude()
  centerLng?: number;

  @IsString()
  @IsOptional()
  @Type(() => String)
  address?: string;

  @IsString()
  @IsOptional()
  propertySerialId?: string;

  @IsBoolean()
  @IsOptional()
  @Type(() => Boolean)
  directBookingHost?: boolean;

  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  pets?: number;

  @IsString()
  @IsOptional()
  @Type(() => String)
  searchTitle?: string;
}
