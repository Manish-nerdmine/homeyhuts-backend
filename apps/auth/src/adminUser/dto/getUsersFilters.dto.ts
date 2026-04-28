import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class GetUsersByFilters {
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
  @IsNotEmpty()
  userSubType: string;
}
