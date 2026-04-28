import { GuestDetails, OtherOTASource } from '@app/common';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDecimal,
  IsEnum,
  IsNotEmpty,
  IsNotEmptyObject,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Types } from 'mongoose';
import { BookingContactDetail } from '../../dto/createBooking.dto';

class PriceDetails {
  @IsNumber()
  @IsNotEmpty()
  totalAmount: number;

  @IsNumber()
  @IsNotEmpty()
  homeyhutsFees: number;

  @IsNumber()
  @IsNotEmpty()
  ownerPayout: number;
}

export class CancellationPriceDetails {
  @IsNumber()
  @IsNotEmpty()
  homeyhutsFees: number;

  @IsNumber()
  @IsNotEmpty()
  ownerPayout: number;
}

export class CreateOtherOTABookingDto {
  @IsNotEmptyObject()
  @IsObject()
  @Type(() => BookingContactDetail)
  @ValidateNested()
  bookingContactDetail: BookingContactDetail;

  @IsNotEmpty()
  @IsString()
  checkInDate: string;

  @IsNotEmpty()
  @IsString()
  checkOutDate: string;

  @IsString()
  @IsNotEmpty()
  propertyId?: Types.ObjectId;

  @IsNotEmptyObject()
  @IsObject()
  @Type(() => GuestDetails)
  @ValidateNested()
  guestDetails: GuestDetails;

  @IsEnum(OtherOTASource)
  @IsString()
  @IsNotEmpty()
  source: OtherOTASource;

  @IsString()
  @IsNotEmpty()
  sourceBookingId: string;

  @IsNotEmptyObject()
  @IsObject()
  @Type(() => PriceDetails)
  @ValidateNested()
  priceDetails: PriceDetails;

  @IsBoolean()
  @IsOptional()
  isNotification?: boolean;

  @IsString()
  @IsOptional()
  channelManagerBookingId: string;
}

export class MarkAsOtherOTAPaidBodyDto {
  @IsString()
  @IsNotEmpty()
  id: string;

  @IsString()
  @IsNotEmpty()
  userType: string;

  @IsBoolean()
  @IsOptional()
  isNotification?: boolean;
}


export class UpdateBookingFromCMDto {
  @IsString()
  @IsNotEmpty()
  sourceBookingId: string;

  @IsString()
  @IsOptional()
  checkInDate: string;

  @IsString()
  @IsOptional()
  checkOutDate: string;


  @IsString()
  @IsOptional()
  bookingContactDetail: BookingContactDetail;

  @IsString()
  @IsOptional()
  guestDetails: GuestDetails;

  @IsString()
  @IsOptional()
  priceDetails: PriceDetails;

  @IsString()
  @IsOptional()
  propertyId?: Types.ObjectId;

  @IsString()
  @IsOptional()
  channelManagerBookingId: string;

  @IsEnum(OtherOTASource)
  @IsString()
  @IsOptional()
  source: OtherOTASource;

  @IsString()
  @IsOptional()
  legacySourceBookingId?: string;

  @IsString()
  @IsOptional()
  legacyChannelManagerBookingId?: string;
}

export class AddNotesDto {
  @IsString()
  @IsNotEmpty()
  id: string;

  @IsString()
  @IsNotEmpty()
  notes: string;
}