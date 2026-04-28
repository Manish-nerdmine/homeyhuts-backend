import { ApiProperty } from '@nestjs/swagger';
import { IsISO8601, IsOptional } from 'class-validator';

export class GetPropertyBookingExportDto {
  @ApiProperty({ 
    description: 'Start date (ISO string)', 
    example: '2025-12-01',
    required: false,
    default: '2025-12-01'
  })
  @IsISO8601()
  @IsOptional()
  from?: string;

  @ApiProperty({ 
    description: 'End date (ISO string)', 
    example: '2026-03-16',
    required: false
  })
  @IsISO8601()
  @IsOptional()
  to?: string;
}
