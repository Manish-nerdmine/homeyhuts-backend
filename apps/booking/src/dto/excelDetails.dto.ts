import { IsOptional, IsString } from 'class-validator';

export class ExcelDetailsDto {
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
  state?: string;
}
