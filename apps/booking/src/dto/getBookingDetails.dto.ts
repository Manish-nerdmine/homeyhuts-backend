import { BookedVia } from '@app/common';
import { IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';

export class GetBookingDetailsDto {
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

  @IsString()
  @IsOptional()
  checkIn?: string;

  @IsString()
  @IsOptional()
  checkOut?: string;

  @IsString()
  @IsOptional()
  bookedVia?: BookedVia;
}

export class GetBookingGlobalSearch {
  @IsString()
  @IsNotEmpty()
  @IsOptional()
  filter?: string;

  @IsString()
  @IsNotEmpty()
  @IsOptional()
  search?: string;
}

export class GetBookingDetailsByBookingNumberDto {
  
  @IsString()
  @IsNotEmpty()
  page: number;

  @IsString()
  @IsNotEmpty()
  pageSize: number;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsString()
  sort?: string;

  @IsOptional()
  @IsString()
  sortBy?: string;

  @IsString()
  @IsOptional()
  checkIn?: string;

  @IsString()
  @IsOptional()
  checkOut?: string;

  @IsString()
  @IsOptional()
  propertyId?: string;
}

export class GetRecentBooking {
  @IsNumber()
  @IsOptional()
  limit?: number;
}

export enum BookingChartFilter {
  last7Days = 'last-7-days',
  last30Days = 'last-30-days',
  last12Months = 'last-12-months',
}

export class GetBookingChartData {
  @IsEnum(BookingChartFilter)
  filter: BookingChartFilter;
}
