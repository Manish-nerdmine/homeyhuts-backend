import {
  IsString,
  IsOptional,
  IsEmail,
  IsPhoneNumber,
  IsLatitude,
  IsLongitude,
  IsISO31661Alpha2,
  IsBoolean,
  IsNumber,
  IsArray,
  ValidateNested,
  IsUrl,
} from 'class-validator';
import { Type } from 'class-transformer';

class SettingsDto {
  @IsBoolean()
  allow_availability_autoupdate_on_confirmation: boolean;

  @IsBoolean()
  allow_availability_autoupdate_on_modification: boolean;

  @IsBoolean()
  allow_availability_autoupdate_on_cancellation: boolean;

  @IsString()
  min_stay_type?: string;

  @IsOptional()
  @IsNumber()
  min_price?: number;

  @IsOptional()
  @IsNumber()
  max_price?: number;

  @IsNumber()
  state_length?: number;

  @IsString()
  cut_off_time?: string;

  @IsNumber()
  cut_off_days?: number;

  @IsOptional()
  @IsNumber()
  max_day_advance?: number;
}

class PhotoDto {
  @IsUrl()
  url: string;

  @IsNumber()
  position: number;

  @IsString()
  author: string;

  @IsString()
  kind: string;

  @IsString()
  description?: string;
}

class ContentDto {
  @IsString()
  description?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PhotoDto)
  photos?: PhotoDto[];

  @IsString()
  important_information?: string;
}

export class PropertyDto {
  @IsString()
  title: string;

  @IsString()
  currency: string;

  @IsEmail()
  email?: string;

  @IsPhoneNumber(null)
  phone?: string;

  @IsString()
  zip_code: string;

  @IsISO31661Alpha2()
  country: string;

  @IsString()
  state: string;

  @IsString()
  city: string;

  @IsString()
  address: string;

  @IsLongitude()
  longitude: string;

  @IsLatitude()
  latitude: string;

  @IsString()
  timezone?: string;

  @IsArray()
  @IsOptional()
  facilities?: any[];

  @IsString()
  property_type?: string;

  @IsOptional()
  @IsString()
  group_id?: string;

  @ValidateNested()
  @Type(() => SettingsDto)
  settings?: SettingsDto;

  @ValidateNested()
  @Type(() => ContentDto)
  content?: ContentDto;

  @IsOptional()
  @IsUrl()
  logo_url?: string;

  @IsOptional()
  @IsUrl()
  website?: string;
}

export class CreatePropertyDto {
  @ValidateNested()
  @Type(() => PropertyDto)
  property: PropertyDto;
}

export class PropertyTitleDto {
  @IsString()
  title: string;
}
