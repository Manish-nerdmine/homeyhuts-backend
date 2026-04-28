import { IsString, MaxLength, IsUUID, IsBoolean, IsOptional } from 'class-validator';

export class PropertyListDto {
  @IsString()
  @IsOptional()
  page?: string;

  @IsString()
  @IsOptional()
  pageSize?: string;

  @IsString()
  @MaxLength(255)
  @IsOptional()
  title?: string;

  @IsUUID()
  @IsOptional()
  id?: string;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @IsString()
  @IsOptional()
  search?: string;
}
