import {
  IsBoolean,
  IsDecimal,
  IsEmail,
  IsEnum,
  IsMobilePhone,
  IsNotEmpty,
  IsNotEmptyObject,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Date, Types } from 'mongoose';
import { Transform, Type } from 'class-transformer';
import { BookedVia, OtherOTASource, GSTDetails } from '@app/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { UserFileType } from '@app/common/models/userFiles.schema';

class GuestDetails {
  adult: number;
  children: number;
  infants: number;
  pets: number;
  adults?: number;
}

class GuestGSTDetails {
  @IsNotEmpty()
  @IsString()
  gstNumber: string;

  @IsNotEmpty()
  @IsString()
  gstCompanyName: string;
}

export class BookingContactDetail {
  @IsNotEmpty()
  @IsString()
  firstName: string;

  @IsOptional()
  @IsString()
  lastName?: string;

  @IsNotEmpty()
  @IsString()
  countryCode: string;

  @IsNotEmpty()
  @IsString()
  phone: string;

  @IsOptional()
  @IsString()
  @IsEmail()
  @Transform(({ value }) => (value ? value?.toLowerCase() : value))
  email?: string;
}

export class TAGuestDetails {
  @IsNotEmpty()
  @IsString()
  firstName: string;

  @IsOptional()
  @IsString()
  lastName?: string;

  @IsNotEmpty()
  @IsString()
  countryCode: string;

  @IsNotEmpty()
  @IsMobilePhone('en-IN')
  phone: string;

  @IsOptional()
  @IsString()
  @IsEmail()
  @Transform(({ value }) => (value ? value?.toLowerCase() : value))
  email?: string;
}

export class CreateBookingDto {
  @IsNotEmptyObject()
  @IsObject()
  @Type(() => BookingContactDetail)
  @ValidateNested()
  bookingContactDetail: BookingContactDetail;

  @IsNotEmpty()
  @IsString()
  checkInDate: Date;

  @IsNotEmpty()
  @IsString()
  checkOutDate: Date;

  @IsNotEmpty()
  @IsString()
  checkInDateTime: Date;

  @IsNotEmpty()
  @IsString()
  checkOutDateTime: Date;

  @IsEnum(BookedVia)
  @IsOptional()
  @Transform(({ value }) => value ?? BookedVia.WEBPLATFORM)
  bookedVia: BookedVia = BookedVia.WEBPLATFORM;

  @IsString()
  @IsNotEmpty()
  @ValidateIf((o) => !o.propertySerialId || o.propertyId)
  propertyId?: Types.ObjectId;

  @IsNumber()
  @IsNotEmpty()
  @Type(() => Number)
  @ValidateIf((o) => o.propertySerialId || !o.propertyId)
  propertySerialId?: number;

  @IsString()
  @IsOptional()
  promoCode: string;

  @IsNotEmptyObject()
  @IsObject()
  @Type(() => GuestDetails)
  @ValidateNested()
  guestDetails: GuestDetails;

  @IsObject()
  @Type(() => GuestDetails)
  @ValidateNested()
  @IsOptional()
  guestGSTDetails?: GuestGSTDetails;

  @IsObject()
  @Type(() => TAGuestDetails)
  @ValidateNested()
  @IsOptional()
  taGuestDetails?: TAGuestDetails;

  @IsBoolean()
  @IsOptional()
  isTANotication: boolean;
}

export class CreateDirectBookingDto {
  @IsNotEmptyObject()
  @IsObject()
  @Type(() => BookingContactDetail)
  @ValidateNested()
  bookingContactDetail: BookingContactDetail;

  @IsOptional()
  @IsString()
  bookingAgentName?: string;

  @IsNotEmpty()
  @IsString()
  checkInDate: Date;

  @IsNotEmpty()
  @IsString()
  checkOutDate: Date;

  @IsNotEmpty()
  @IsString()
  checkInDateTime: Date;

  @IsNotEmpty()
  @IsString()
  checkOutDateTime: Date;

  @IsString()
  @IsNotEmpty()
  propertyId?: Types.ObjectId;

  @IsNotEmptyObject()
  @IsObject()
  @Type(() => GuestDetails)
  @ValidateNested()
  guestDetails: GuestDetails;

  @IsNotEmpty()
  @IsNumber()
  @Min(1)
  @Max(1000000)
  totalAmount: number;

  @IsNotEmpty()
  @IsNumber()
  @Min(1)
  @Max(1000000)
  collectibleAmount: number;

  @IsOptional()
  @IsString()
  guestNotes?: string;

  @IsOptional()
  @IsString()
  internalNotes?: string;
}

export class CreateBookingRequestDto {
  @IsNotEmptyObject()
  @IsObject()
  @Type(() => BookingContactDetail)
  @ValidateNested()
  bookingContactDetail: BookingContactDetail;

  @IsNotEmpty()
  @IsString()
  checkInDate: Date;

  @IsNotEmpty()
  @IsString()
  checkOutDate: Date;

  @IsNotEmpty()
  @IsString()
  checkInDateTime: Date;

  @IsNotEmpty()
  @IsString()
  checkOutDateTime: Date;

  @IsEnum(BookedVia)
  @IsOptional()
  @Transform(({ value }) => value ?? BookedVia.WEBPLATFORM)
  bookedVia: BookedVia = BookedVia.WEBPLATFORM;

  @IsString()
  @IsNotEmpty()
  @ValidateIf((o) => !o.propertySerialId || o.propertyId)
  propertyId?: Types.ObjectId;

  @IsNumber()
  @IsNotEmpty()
  @Type(() => Number)
  @ValidateIf((o) => o.propertySerialId || !o.propertyId)
  propertySerialId?: number;

  @IsString()
  @IsOptional()
  promoCode: string;

  @IsNotEmptyObject()
  @IsObject()
  @Type(() => GuestDetails)
  @ValidateNested()
  guestDetails: GuestDetails;

  @IsObject()
  @Type(() => GuestDetails)
  @ValidateNested()
  @IsOptional()
  guestGSTDetails?: GuestGSTDetails;
}

// Direct Booking Dto

export class DirectOfflineBookingDto {
  @ApiProperty({ description: 'Check-in date', example: '2026-01-15' })
  @IsNotEmpty()
  @IsString()
  checkInDate: string;

  @ApiProperty({ description: 'Check-out date', example: '2026-01-18' })
  @IsNotEmpty()
  @IsString()
  checkOutDate: string;

  @ApiProperty({ description: 'Guest contact details including name, phone, and email' })
  @IsNotEmptyObject()
  @IsObject()
  @Type(() => BookingContactDetail)
  @ValidateNested()
  bookingContactDetail: BookingContactDetail;

  @ApiPropertyOptional({
    description: 'Booking agent name for manual booking',
    example: 'Rahul Sharma',
  })
  @IsOptional()
  @IsString()
  bookingAgentName?: string;

  @ApiProperty({
    description: 'Number of guests by category',
    example: { adult: 2, children: 1, infants: 0, pets: 0 },
  })
  @IsNotEmptyObject()
  @IsObject()
  @Type(() => GuestDetails)
  @ValidateNested()
  guestDetails: GuestDetails;

  @ApiProperty({
    description: 'MongoDB ObjectId of the property',
    example: '507f1f77bcf86cd799439011',
  })
  @IsNotEmpty()
  @IsString()
  propertyId: string;

  @ApiPropertyOptional({ description: 'GST details for billing' })
  @IsNotEmptyObject()
  @IsOptional()
  @IsObject()
  @Type(() => GSTDetails)
  @ValidateNested()
  gstDetails?: GSTDetails;

  @ApiProperty({ description: 'Total booking amount in INR', example: 15000 })
  @IsNotEmpty()
  @IsNumber()
  totalAmount: number;

  @ApiPropertyOptional({
    description: 'Advance payment received',
    example: 5000,
    minimum: 0,
    maximum: 1000000,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1000000)
  advanceAmount?: number;

  @ApiPropertyOptional({
    description: 'Balance amount pending',
    example: 10000,
    minimum: 0,
    maximum: 1000000,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1000000)
  balanceAmount?: number;

  @ApiPropertyOptional({
    description: 'Internal notes visible only to staff',
    example: 'Guest prefers early check-in',
  })
  @IsOptional()
  @IsString()
  @MaxLength(600)
  internalNotes?: string;

  @ApiPropertyOptional({
    description:
      'Guest-facing notes or check-in details to include in manual-booking communication',
    example: 'Self check-in after 2 PM. Please call 30 minutes before arrival.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(600)
  notesForGuest?: string;

  @ApiPropertyOptional({
    description: 'Whether to send booking notification to guest and host',
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  isNotified?: boolean;

  @ApiPropertyOptional({
    description: 'File attachments like ID proofs or payment receipts',
    type: () => [AttachmentFile],
  })
  @IsOptional()
  @Type(() => AttachmentFile)
  @ValidateNested()
  attachments?: AttachmentFile[];
}

export class AttachmentFile {
  @ApiProperty({ description: 'Type of attachment', example: 'id_proof', enum: UserFileType })
  @IsNotEmpty()
  @IsString()
  type: string;

  @ApiProperty({
    description: 'URL of the uploaded file',
    example: 'https://storage.example.com/files/document.pdf',
  })
  @IsNotEmpty()
  @IsString()
  fileUrl: string;

  @ApiProperty({ description: 'File extension', example: 'pdf' })
  @IsNotEmpty()
  @IsString()
  extension: string;

  @ApiProperty({ description: 'Original file name', example: 'guest_id_proof.pdf' })
  @IsNotEmpty()
  @IsString()
  name: string;
}

export class UpdateDirectOfflineBookingDto {
  @ApiPropertyOptional({ description: 'Updated guest contact details' })
  @IsOptional()
  @IsObject()
  @Type(() => BookingContactDetail)
  @ValidateNested()
  bookingContactDetail?: BookingContactDetail;

  @ApiPropertyOptional({ description: 'Updated booking agent name', example: 'Rahul Sharma' })
  @IsOptional()
  @IsString()
  bookingAgentName?: string;

  @ApiPropertyOptional({ description: 'Updated guest count details' })
  @IsOptional()
  @IsObject()
  @Type(() => GuestDetails)
  @ValidateNested()
  guestDetails?: GuestDetails;

  @ApiPropertyOptional({ description: 'Updated GST details' })
  @IsOptional()
  @IsObject()
  @Type(() => GSTDetails)
  @ValidateNested()
  gstDetails?: GSTDetails;

  @ApiPropertyOptional({ description: 'Updated check-in date', example: '2026-01-16' })
  @IsOptional()
  @IsString()
  checkInDate?: string;

  @ApiPropertyOptional({ description: 'Updated check-out date', example: '2026-01-20' })
  @IsOptional()
  @IsString()
  checkOutDate?: string;

  @ApiPropertyOptional({ description: 'Updated total amount in INR', example: 18000 })
  @IsOptional()
  @IsNumber()
  totalAmount?: number;

  @ApiPropertyOptional({ description: 'Updated advance payment amount', example: 8000 })
  @IsOptional()
  @IsNumber()
  advanceAmount?: number;

  @ApiPropertyOptional({ description: 'Updated balance amount', example: 10000 })
  @IsOptional()
  @IsNumber()
  balanceAmount?: number;

  @ApiPropertyOptional({
    description: 'Updated internal notes',
    example: 'Guest requested late checkout',
  })
  @IsOptional()
  @IsString()
  @MaxLength(600)
  internalNotes?: string;

  @ApiPropertyOptional({
    description: 'Updated guest-facing notes or check-in details',
    example: 'Reception closes at 8 PM. Please share ETA in advance.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(600)
  notesForGuest?: string;

  @ApiPropertyOptional({ description: 'Updated file attachments', type: () => [AttachmentFile] })
  @IsOptional()
  @Type(() => AttachmentFile)
  @ValidateNested({ each: true })
  attachments?: AttachmentFile[];

  @ApiPropertyOptional({
    description: 'Whether to send update notification to guest and host',
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  isNotified?: boolean;
}
