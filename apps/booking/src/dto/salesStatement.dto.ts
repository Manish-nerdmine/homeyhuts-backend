import { IsBoolean, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';

export class SalesStatementDto {
  @IsNumber()
  @IsNotEmpty()
  page: number = 1;

  @IsNumber()
  @IsNotEmpty()
  pageSize: number = 10;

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
  dateFilter?: string;

  @IsString()
  @IsOptional()
  dateFilterType?: string;

  @IsString()
  @IsOptional()
  checkInFrom?: string;

  @IsString()
  @IsOptional()
  checkInTo?: string;

  @IsString()
  @IsOptional()
  hostId?: string;

  @IsOptional()
  propertyIds?: string[];
}


export class MarkAsPaidBodyDto {
  @IsNumber()
  @IsNotEmpty()
  bookingId: number;

  @IsString()
  @IsNotEmpty()
  userType: string;

  @IsBoolean()
  @IsOptional()
  isNotification?: boolean
}
