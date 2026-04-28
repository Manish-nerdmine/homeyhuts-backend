import { IsString, IsOptional, IsEnum } from 'class-validator';
import { AlertStatus } from '@app/common/models/bookingAlert.schema';

export class ResolveAlertDto {
  @IsString()
  alertId: string;

  @IsString()
  resolvedBy: string;

  @IsOptional()
  @IsString()
  note?: string;
}

export class AcknowledgeAlertDto {
  @IsString()
  alertId: string;

  @IsString()
  acknowledgedBy: string;
}

export class UpsertBookingAlertDto {
  @IsString()
  bookingId: string;

  @IsOptional()
  @IsString()
  formattedBookingId?: string;

  @IsString()
  alertType: string;

  @IsString()
  severity: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  bookingSnapshot?: Record<string, any>;

  @IsOptional()
  razorpayVerification?: Record<string, any>;

  @IsOptional()
  @IsString()
  propertyId?: string;

  @IsOptional()
  @IsString()
  propertyName?: string;

  @IsOptional()
  @IsString()
  guestName?: string;

  @IsOptional()
  @IsString()
  guestPhone?: string;

  @IsOptional()
  @IsString()
  guestEmail?: string;

  @IsOptional()
  @IsString()
  userId?: string;
}
