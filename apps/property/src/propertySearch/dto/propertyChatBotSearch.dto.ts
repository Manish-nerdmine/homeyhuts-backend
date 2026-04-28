import { Type } from 'class-transformer';
import {
  IsDate,
  IsLatitude,
  IsLongitude,
  IsNumber,
  IsOptional,
  IsString,
  ValidateIf,
} from 'class-validator';

export class PropertyChatBotSearchDto {
  @IsNumber()
  @IsOptional()
  @ValidateIf((o) => !o.propertySerialId) // Only validate page if propertySerialId is not provided
  @Type(() => Number)
  page: number = 1;

  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  @ValidateIf((o) => !o.propertySerialId) // Only validate pageSize if propertySerialId is not provided
  pageSize: number = 10;

  @Type(() => Number)
  @IsLatitude()
  @IsOptional()
  @ValidateIf((o) => !o.propertySerialId) // Only validate neLat if propertySerialId is not provided
  neLat: number = 0.0;

  @Type(() => Number)
  @IsLongitude()
  @IsOptional()
  @ValidateIf((o) => !o.propertySerialId) // Only validate neLng if propertySerialId is not provided
  neLng: number = 0.0;

  @Type(() => Number)
  @IsLatitude()
  @IsOptional()
  @ValidateIf((o) => !o.propertySerialId) // Only validate swLat if propertySerialId is not provided
  swLat: number = 0.0;

  @Type(() => Number)
  @IsLongitude()
  @IsOptional()
  @ValidateIf((o) => !o.propertySerialId) // Only validate swLng if propertySerialId is not provided
  swLng: number = 0.0;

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
