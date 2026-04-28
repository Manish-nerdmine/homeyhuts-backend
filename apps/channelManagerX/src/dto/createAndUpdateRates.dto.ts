import {
  IsUUID,
  IsOptional,
  IsArray,
  IsBoolean,
  IsInt,
  Min,
  ValidateNested,
  IsDateString,
  IsIn,
  IsString,
  IsObject,
  IsNumber,
} from 'class-validator';
import { Type } from 'class-transformer';

const DAYS_OF_WEEK = ['mo', 'tu', 'we', 'th', 'fr', 'sa', 'su'];

class RateChangeDto {
  @IsString()
  property_id: string;

  // @IsUUID()
  @IsString()
  rate_plan_id: string;

  @IsOptional()
  @IsDateString()
  date?: string;

  @IsOptional()
  @IsDateString()
  date_from?: string;

  @IsOptional()
  @IsDateString()
  date_to?: string;

  @IsOptional()
  @IsArray()
  @IsIn(DAYS_OF_WEEK, { each: true })
  days?: string[];

  @IsOptional()
  @IsNumber()
  @Min(0)
  rate?: number;

  @IsOptional()
  @IsString()
  min_stay_arrival?: string;

  @IsOptional()
  @IsString()
  min_stay_through?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  min_stay?: number;

  @IsOptional()
  @IsString()
  max_stay?: string;

  @IsOptional()
  @IsBoolean()
  closed_to_arrival?: boolean;

  @IsOptional()
  @IsBoolean()
  closed_to_departure?: boolean;

  @IsOptional()
  @IsBoolean()
  stop_sell?: boolean;
}

export class UpdateRatesDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RateChangeDto)
  values: RateChangeDto[];
}

export class UpdateBulkRatesDto {
  @IsString()
  from: string;

  @IsString()
  to: string;

  @IsArray()
  days: string[];

  @IsString()
  propertyId: string;

  @IsString()
  hhPropertyId: string;

  @IsObject()
  price: Record<string, number>; // homeyhuts and ratePlanId keys with price
}
