import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsOptional, IsDateString, IsIn, IsArray } from 'class-validator';
import { Transform } from 'class-transformer';

export class GetDashboardDataDto {
  @ApiProperty({
    description: 'Start date for the dashboard data (YYYY-MM-DD)',
    example: '2025-11-14',
  })
  @IsNotEmpty()
  @IsDateString()
  fromDate: string;

  @ApiProperty({
    description: 'End date for the dashboard data (YYYY-MM-DD)',
    example: '2025-11-20',
  })
  @IsNotEmpty()
  @IsDateString()
  toDate: string;

  @ApiProperty({
    description:
      'Property ID(s) to filter by. For host users: ignored (shows all their properties). For admin users: use "all" for all properties, or provide multiple propertyIds',
    example: 'all',
    required: false,
    type: String,
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @Transform(({ value }) => {
    // Handle both single value and array from query params
    if (Array.isArray(value)) return value;
    if (typeof value === 'string') {
      // Split comma-separated values
      return value.includes(',') ? value.split(',').map(v => v.trim()) : [value];
    }
    return value;
  })
  propertyId?: string[];

  @ApiProperty({
    description: 'Filter bookings by date field. "checkInDate" filters by check-in date, "bookingDate" filters by booking creation date',
    example: 'checkInDate',
    required: false,
    default: 'bookingDatebookingDate',
    enum: ['checkInDate', 'bookingDate'],
  })
  @IsOptional()
  @IsIn(['checkInDate', 'bookingDate'])
  dateFilter?: 'checkInDate' | 'bookingDate';
}
