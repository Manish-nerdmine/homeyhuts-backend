import { Type } from 'class-transformer';
import { PropertyStatusType } from '@app/common';
import { IsString, IsNotEmpty, IsEnum, IsOptional, IsBoolean, IsNumber } from 'class-validator';
export class UpdatePropertySettingValuedDto {
  @IsNumber()
  @IsNotEmpty()
  @Type(() => Number)
  propertySerialId: number;

  @IsString()
  @IsOptional()
  checkIn?: string;

  @IsString()
  @IsOptional()
  checkOut?: string;

  @IsString()
  @IsOptional()
  countryCode?: string;

  @IsString()
  @IsOptional()
  phone?: string;

  @IsBoolean()
  @IsOptional()
  isDisplayPhone?: boolean;

  @IsString()
  @IsOptional()
  minimumGuestAge?: string;

  @IsString()
  @IsOptional()
  checkInMethod?: string;

  @IsString()
  @IsOptional()
  checkInInstruction?: string;

  @IsBoolean()
  @IsOptional()
  isInstantBooking?: boolean;

  @IsOptional()
  @IsBoolean()
  bookingVerifiedProfile?: boolean;

  @IsOptional()
  @IsBoolean()
  bookingExclusiveListing?: boolean;

  @IsOptional()
  @IsEnum(PropertyStatusType)
  propertyStatus?: PropertyStatusType;

  @IsString()
  @IsOptional()
  managedService?: string;
}
