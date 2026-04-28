import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class GetPromoDetailDto {
  @IsString()
  @IsNotEmpty()
  page: number;

  @IsString()
  @IsNotEmpty()
  pageSize: number;

  @IsString()
  @IsOptional()
  search?: string;
}
