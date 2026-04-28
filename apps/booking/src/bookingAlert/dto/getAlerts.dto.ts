import { IsOptional, IsString, IsNumber, IsEnum } from 'class-validator';
import { AlertType, AlertSeverity, AlertStatus } from '@app/common/models/bookingAlert.schema';

export class GetAlertsDto {
  @IsOptional()
  @IsNumber()
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  limit?: number = 20;

  @IsOptional()
  @IsEnum(AlertStatus)
  status?: string;

  @IsOptional()
  @IsEnum(AlertSeverity)
  severity?: string;

  @IsOptional()
  @IsEnum(AlertType)
  alertType?: string;

  @IsOptional()
  @IsString()
  from?: string;

  @IsOptional()
  @IsString()
  to?: string;
}

export class GetStuckBookingsDto {
  @IsString()
  type: string;

  @IsNumber()
  timeoutMinutes: number;

  @IsNumber()
  maxAgeHours: number;
}
