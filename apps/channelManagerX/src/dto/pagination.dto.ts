import { IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';

export class PaginationDto {
  @IsString()
  @IsOptional()
  page?: string;

  @IsString()
  @IsOptional()
  pageSize?: string;

  @IsUUID()
  @IsNotEmpty()
  propertyId: string;
}
