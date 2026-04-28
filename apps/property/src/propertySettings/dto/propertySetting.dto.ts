import { Type } from 'class-transformer';
import { PropertyCurrentSteps, PropertyStatusType } from '@app/common';
import { IsBoolean, IsEnum, IsNotEmpty, IsNumber, IsObject, IsOptional, IsString } from 'class-validator';

export class CreatePropertySettingDto {
  // @IsOptional()
  // cleaningFees?: any;

  @IsOptional()
  additionalTax?: any;

  @IsOptional()
  @IsBoolean()
  isOfferFirstBooking?: any;

  @IsOptional()
  instantDiscount?: any;

  @IsOptional()
  extraGuestFee?: any;

  @IsOptional()
  weeklyDiscount?: any;

  @IsOptional()
  monthlyDiscount?: any;

  @IsOptional()
  moreThanMonthDiscount?: any;

  @IsOptional()
  minimumNightStay?: any;

  @IsOptional()
  maximumNightStay?: any;

  @IsOptional()
  advanceBookingLength?: any;

  @IsOptional()
  standardCancellationPolicy?: any;

  @IsOptional()
  longTermCancellationPolicy?: any;

  @IsOptional()
  houseRules?: any;

  @IsOptional()
  aboutYourHome?: any;

  @IsOptional()
  additionalHouseRules?: string;

  @IsString()
  @IsOptional()
  guestAllowed?: string;

  @IsString()
  @IsOptional()
  bedRoom?: string;

  @IsString()
  @IsOptional()
  bed?: string;

  @IsString()
  @IsOptional()
  bathRoom?: string;

  @IsOptional()
  @IsEnum(PropertyCurrentSteps)
  propertyCurrentStep?: PropertyCurrentSteps;

  @IsOptional()
  @IsEnum(PropertyStatusType)
  propertyStatus?: PropertyStatusType;

  @IsNumber()
  @IsNotEmpty()
  @Type(() => Number)
  propertySerialId: number;

  @IsString()
  @IsOptional()
  managedService?: string;

  @IsObject()
  @IsOptional()
  featured?: any;

  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  copyPropertyId?: number;
}
