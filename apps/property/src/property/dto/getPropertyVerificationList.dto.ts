import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class GetPropertyVerificationListDto {
  @IsString()
  @IsNotEmpty()
  page?: number;

  @IsString()
  @IsNotEmpty()
  pageSize?: number;

  @IsString()
  @IsOptional()
  sortId?: string;

  @IsString()
  @IsOptional()
  sortBy?: string;

  @IsString()
  @IsOptional()
  search?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  planType?: string;

  @IsOptional()
  @IsString()
  fromDate?: string;

  @IsOptional()
  @IsString()
  to?: string;
}
