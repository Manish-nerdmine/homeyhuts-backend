import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsOptional, IsDateString, IsIn, IsNumber, Min, IsArray } from 'class-validator';
import { Type, Transform } from 'class-transformer';

export class GetBookingInfoDto {
    @ApiProperty({
        description: 'Start date for the booking data (YYYY-MM-DD)',
        example: '2025-11-14',
    })
    @IsNotEmpty()
    @IsDateString()
    fromDate: string;

    @ApiProperty({
        description: 'End date for the booking data (YYYY-MM-DD)',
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
        default: 'bookingDate',
        enum: ['checkInDate', 'bookingDate'],
    })
    @IsOptional()
    @IsIn(['checkInDate', 'bookingDate'])
    dateFilter?: 'checkInDate' | 'bookingDate';

    @ApiProperty({
        description: 'Page number for pagination',
        example: 1,
        required: false,
        default: 1,
    })
    @IsOptional()
    @Type(() => Number)
    @IsNumber()
    @Min(1)
    page?: number;

    @ApiProperty({
        description: 'Number of items per page',
        example: 10,
        required: false,
        default: 10,
    })
    @IsOptional()
    @Type(() => Number)
    @IsNumber()
    @Min(1)
    pageSize?: number;
}
