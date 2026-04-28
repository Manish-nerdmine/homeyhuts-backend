import { Type } from 'class-transformer';
import { IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';

export class PropertyHomePageListDto {
  @IsNumber()
  @IsNotEmpty()
  @Type(() => Number)
  page: number;

  @IsNumber()
  @IsNotEmpty()
  @Type(() => Number)
  pageSize: number;

  @IsString()
  @IsOptional()
  @Type(() => String)
  propertyUnique?: string;

  @IsString()
  @IsOptional()
  @Type(() => String)
  directBookingHost?: string;

  @IsString()
  @IsOptional()
  @Type(() => String)
  hotPrice?: string;
}
