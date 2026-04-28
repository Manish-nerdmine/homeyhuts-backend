import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsArray, IsIn, IsISO8601, IsOptional, IsString } from 'class-validator';

const csvToArray = (value: any): string[] => {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);
  }
  return [];
};

export class GetPropertyOccupancyExportDto {
  @ApiProperty({ description: 'Free-text search across title, serial, city, state', required: false })
  @IsString()
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  search?: string;

  @ApiProperty({ description: 'Selected weekdays (CSV)', example: 'monday,tuesday', required: false })
  @IsArray()
  @IsOptional()
  @Transform(({ value }) => csvToArray(value))
  selectedDays?: string[];

  @ApiProperty({ description: 'Service types (CSV)', example: 'diy,half-service', required: false })
  @IsOptional()
  // @Transform(({ value }) => csvToArray(value))
  serviceType?: string;

  @ApiProperty({ description: 'Occupancy rules (CSV of <op>_<value>)', example: 'gte_40,lte_90', required: false })
  @IsArray()
  @IsOptional()
  @Transform(({ value }) => csvToArray(value))
  occupancyRules?: string[];

  @ApiProperty({ description: 'Combine rule operator', example: 'and', required: false })
  @IsString()
  @IsOptional()
  @IsIn(['and', 'or'])
  @Transform(({ value }) => (typeof value === 'string' ? value.toLowerCase() : 'and'))
  occupancyOp?: string;

  @ApiProperty({ description: 'Start date (ISO string)', example: '2025-01-01' })
  @IsISO8601()
  from: string;

  @ApiProperty({ 
    description: 'End date (ISO string) - EXCLUSIVE (not counted in range)', 
    example: '2025-01-31',
    required: true
  })
  @IsISO8601()
  to: string;
}