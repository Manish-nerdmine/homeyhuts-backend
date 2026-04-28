import {
  IsString,
  IsUUID,
  IsOptional,
  IsArray,
  IsBoolean,
  IsInt,
  Min,
  MaxLength,
  ValidateNested,
  IsIn,
  IsNumber,
} from 'class-validator';
import { Type } from 'class-transformer';

class OccupancyOptionDto {
  @IsInt()
  @Min(1)
  occupancy: number;

  @IsBoolean()
  is_primary: boolean;

  @IsOptional()
  derived_option?: any;

  @IsOptional()
  @IsString()
  rate?: string;
}

class AutoRateSettingsDto {
  @IsOptional()
  settings?: any;
}

export class RatePlanDto {
  @IsString()
  @MaxLength(255)
  title: string;

  @IsUUID()
  property_id: string;

  @IsUUID()
  room_type_id: string;

  @IsOptional()
  @IsUUID()
  tax_set_id?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OccupancyOptionDto)
  options: OccupancyOptionDto[];

  @IsOptional()
  @IsUUID()
  parent_rate_plan_id?: string;

  @IsOptional()
  @IsString()
  @IsIn(['per_room', 'per_person'])
  sell_mode?: string;

  @IsOptional()
  @IsString()
  @IsIn(['manual', 'derived', 'auto', 'cascade'])
  rate_mode?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => AutoRateSettingsDto)
  auto_rate_settings?: AutoRateSettingsDto;

  @IsOptional()
  @IsBoolean()
  inherit_rate?: boolean;

  @IsOptional()
  @IsBoolean()
  inherit_closed_to_arrival?: boolean;

  @IsOptional()
  @IsBoolean()
  inherit_closed_to_departure?: boolean;

  @IsOptional()
  @IsBoolean()
  inherit_stop_sell?: boolean;

  @IsOptional()
  @IsBoolean()
  inherit_min_stay_arrival?: boolean;

  @IsOptional()
  @IsBoolean()
  inherit_min_stay_through?: boolean;

  @IsOptional()
  @IsBoolean()
  inherit_max_stay?: boolean;

  @IsOptional()
  @IsBoolean()
  inherit_max_sell?: boolean;

  @IsOptional()
  @IsBoolean()
  inherit_max_availability?: boolean;

  @IsOptional()
  @IsBoolean()
  inherit_availability_offset?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  children_fee?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  infant_fee?: number;
}

export class CreateAndUpdateRatePlanDto {
  @ValidateNested()
  @Type(() => RatePlanDto)
  rate_plan: RatePlanDto;
}
