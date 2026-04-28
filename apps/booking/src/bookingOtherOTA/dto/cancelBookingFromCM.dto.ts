import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CancelBookingFromCMDto {
  @ApiProperty({
    description: 'Array of date strings (YYYY-MM-DD) to unblock',
    example: ['2026-05-06', '2026-05-07', '2026-05-08'],
    type: [String],
  })
  @IsArray()
  @IsString({ each: true })
  @IsNotEmpty()
  dates: string[];

  @ApiProperty({
    description: 'Property ID',
    example: '698f30883b0a71dc61f542ba',
  })
  @IsString()
  @IsNotEmpty()
  propertyId: string;

  @ApiProperty({
    description: 'Channel manager booking ID (sourceBookingId)',
    example: 'AIRBNB0564',
  })
  @IsString()
  @IsNotEmpty()
  bookingId: string;

  @ApiPropertyOptional({
    description: 'Legacy booking ID fallback for older bookings',
    example: '698f30883b0a71dc61f542ba-5645rgr',
  })
  @IsString()
  @IsOptional()
  legacyBookingId?: string;
}
