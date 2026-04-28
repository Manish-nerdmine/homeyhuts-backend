import { OtherOTASource } from '@app/common';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

enum PayoutStatus {
  Paid = 'Paid',
  UpcomingPay = 'Upcoming Pay',
  PendingPayout = 'Pending Payout',
}

export class GetOtherOTABookingDetailsDto {
  @IsString()
  @IsNotEmpty()
  page: number;

  @IsString()
  @IsNotEmpty()
  pageSize: number;

  @IsString()
  @IsOptional()
  search?: string;

  @IsString()
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  checkIn?: string;

  @IsString()
  @IsOptional()
  checkOut?: string;

  @IsString()
  @IsOptional()
  source?: OtherOTASource;

  @IsString()
  @IsOptional()
  salesStatus?: PayoutStatus;

  @IsOptional()
  propertyIds?: string[];
}
