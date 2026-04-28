import { PropertyStatusType } from '@app/common';
import { Type } from 'class-transformer';
import { IsString, IsNotEmpty, IsEnum, IsOptional, IsBoolean, IsNumber } from 'class-validator';

export class UpdatePropertyStatusdDto {
  @IsNumber()
  @IsNotEmpty()
  @Type(() => Number)
  propertySerialId: number;

  @IsNotEmpty()
  @IsEnum(PropertyStatusType)
  propertyStatus?: string;
  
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
  
  
    @IsString()
    @IsOptional()
    managedService?: string;

  @IsString()
  @IsOptional()
  declinedReason?: string;
}
