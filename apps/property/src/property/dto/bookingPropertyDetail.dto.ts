import { GuestDetails } from '@app/common';
import { Type } from 'class-transformer';
import {
  IsMongoId,
  IsNotEmpty,
  IsNotEmptyObject,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Types } from 'mongoose';

export class BookingPropertyDetailDto {
  @IsString()
  @IsNotEmpty()
  startDate: Date;

  @IsString()
  @IsNotEmpty()
  endDate: Date;

  @IsString()
  @IsOptional()
  value?: string;

  @IsString()
  @IsOptional()
  cancellationPolicy: string;

  @IsString()
  @IsOptional()
  promo?: string;

  @IsString()
  @IsMongoId()
  @IsNotEmpty()
  propertyId: Types.ObjectId;

  @IsNotEmptyObject()
  @IsObject()
  @Type(() => GuestDetails)
  @ValidateNested()
  guestDetails: GuestDetails;

  @IsString()
  @IsOptional()
  b2bPrice?: string;
}
