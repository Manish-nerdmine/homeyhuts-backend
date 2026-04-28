import {
  IsUUID,
  IsOptional,
  IsArray,
  IsInt,
  Min,
  ValidateNested,
  IsDateString,
  IsNumber,
  IsNotEmpty,
  IsString,
  IsMongoId,
  IsObject,
} from 'class-validator';
import { Type } from 'class-transformer';

class AvailabilityChangeDto {
  @IsUUID()
  @IsString()
  property_id: string;

  @IsUUID()
  room_type_id: string;

  @IsDateString()
  date: string;

  @IsInt()
  availability: number;
}

export class AvailabilityDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AvailabilityChangeDto)
  values: AvailabilityChangeDto[];
}

export class UpdateAvailabilityDto {
  @IsString()
  @IsMongoId()
  property_id: string;

  @IsUUID()
  room_type_id: string;

  // @IsOptional()
  // @IsDateString()
  // date?: string;

  @IsOptional()
  @IsDateString()
  date_from?: string;

  @IsOptional()
  @IsDateString()
  date_to?: string;

  @IsInt()
  availability: number;

  @IsArray()
  @IsNotEmpty()
  @IsString({ each: true })
  days: string[];
}

export class UpdateRateByPercentageDto {
  @IsArray()
  @IsNotEmpty()
  @IsString({ each: true })
  datesList: string[];

  @IsNumber()
  value: number;

  @IsString()
  @IsMongoId()
  propertyId: string;

  @IsString()
  @IsNotEmpty()
  type: string;

  @IsOptional()
  @IsArray()
  priceList?: Array<{ date: string; price: number }>;
}

export class GetChannelInfoDto {
  @IsString()
  channel_id: string;
}
