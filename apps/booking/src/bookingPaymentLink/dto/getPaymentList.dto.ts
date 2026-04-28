import { PaymentLinkStatus } from '@app/common';
import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class GetPaymentListDto {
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
  fromDate?: string;

  @IsString()
  @IsOptional()
  toDate?: string;
}

export class CancelPaymentLinkDto {
  @IsString()
  @IsNotEmpty()
  id: string;
}
