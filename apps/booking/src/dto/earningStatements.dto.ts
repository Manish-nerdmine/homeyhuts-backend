import { IsNotEmpty, IsOptional, IsString, IsMongoId, IsNumber } from 'class-validator';
import { Types } from 'mongoose';

export class GetBookingEarningStatementsDto {
  @IsString()
  @IsNotEmpty()
  page: number;

  @IsString()
  @IsNotEmpty()
  pageSize: number;

  @IsString()
  @IsOptional()
  sortId?: string;

  @IsString()
  @IsOptional()
  sortBy?: string;

  @IsString()
  @IsOptional()
  propertyId?: string;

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
}

export class GetInvoicesDto {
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
  month?: string;
}

export class GetReservationList {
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
  source?: string;

  @IsString()
  @IsOptional()
  checkInFrom?: string;

  @IsString()
  @IsOptional()
  checkInTo?: string;

  @IsString()
  @IsOptional()
  dateFilterType?: string;

  @IsString()
  @IsOptional()
  filter?: string;

  @IsString()
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  propertyId?: string;

  @IsString()
  @IsOptional()
  filterPropertyId?: string;

  @IsString()
  @IsOptional()
  planType?: string;

  @IsString()
  @IsOptional()
  tripStatus?: string;
}

export class GetReservationSummaryDto {
  @IsString()
  @IsOptional()
  propertyId?: string;

  @IsString()
  @IsOptional()
  source?: string;

  @IsString()
  @IsOptional()
  planType?: string;
}

export class GetTravelAgentBookingList {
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
}

export class GetBookingRequestDto {
  @IsString()
  @IsNotEmpty()
  page: number;

  @IsString()
  @IsNotEmpty()
  pageSize: number;

  @IsString()
  @IsOptional()
  sortId?: string;

  @IsString()
  @IsOptional()
  sortBy?: string;

  @IsString()
  @IsOptional()
  search?: string;

  @IsString()
  @IsOptional()
  status?: string;
}

export class ApprovedBookingRequestDto {
  @IsNumber()
  @IsNotEmpty()
  bookingId: number;
}

export class DeclinedBookingRequestDto {
  @IsNumber()
  @IsNotEmpty()
  bookingId: number;

  @IsString()
  @IsOptional()
  reasons?: string;
}
