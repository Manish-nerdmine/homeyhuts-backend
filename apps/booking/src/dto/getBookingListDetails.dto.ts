import { IsDate, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class GetHostBookingListDto {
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
  fromDate?: string;

  @IsString()
  @IsOptional()
  toDate?: string;

  @IsString()
  @IsOptional()
  bookingRequestStatus?: string;
}

export class GetBookingStatusCountDto {
  @IsString()
  @IsOptional()
  bookingRequestStatus?: string;
}
