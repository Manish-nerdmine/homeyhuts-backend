import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsNumber, IsOptional, IsString } from 'class-validator';

export class GetPropertyBookingDto {
  @ApiPropertyOptional({ description: 'Check-in date' })
  @IsString()
  @IsOptional()
  checkIn?: string;

  @ApiPropertyOptional({ description: 'Check-out date' })
  @IsString()
  @IsOptional()
  checkOut?: string;

  @ApiPropertyOptional({ description: 'Promo code' })
  @IsString()
  @IsOptional()
  promo?: string;

  @ApiPropertyOptional({ description: 'Number of adults' })
  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  adults?: number;

  @ApiPropertyOptional({ description: 'Number of children' })
  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  children?: number;

  @ApiPropertyOptional({ description: 'B2B price flag' })
  @IsString()
  @IsOptional()
  b2bPrice?: string;
}

class Occupancy {
  @IsString()
  op: string;

  @IsArray()
  rules: {
    type: string;
    value: number;
  }[];
}

export class GetPropertyOccupancyDto {
  @ApiPropertyOptional({ description: 'Search by title, serial ID, or city' })
  @IsString()
  @IsOptional()
  search?: string;

  @ApiPropertyOptional({
    description: 'Occupancy rules (CSV of <op>_<value>)',
    example: 'gte_40,lte_90',
  })
  @IsString()
  @IsOptional()
  occupancyRules?: string;

  @ApiPropertyOptional({ description: 'Service types (CSV)', example: 'Managed,Self' })
  @IsString()
  @IsOptional()
  serviceType?: string;

  @ApiPropertyOptional({ description: 'Combine rule operator (and/or)', example: 'and' })
  @IsString()
  @IsOptional()
  occupancyOp?: string;

  @ApiPropertyOptional({
    description: 'Selected weekdays (CSV)',
    example: 'monday,tuesday,wednesday',
    default: 'monday,tuesday,wednesday,thursday,friday,saturday,sunday',
  })
  @IsString()
  @IsOptional()
  selectedDays?: string = 'monday,tuesday,wednesday,thursday,friday,saturday,sunday';

  @ApiProperty({ description: 'Start date (ISO string)', example: '2025-01-01' })
  @IsString()
  from: string;

  @ApiProperty({ 
    description: 'End date (ISO string) - EXCLUSIVE (not counted in range)', 
    example: '2025-01-31',
    required: true
  })
  @IsString()
  to: string;

  @ApiPropertyOptional({ description: 'Page number', example: 1, default: 1 })
  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  page?: number = 1;

  @ApiPropertyOptional({ description: 'Page size', example: 10, default: 10 })
  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  pageSize?: number = 10;
}
