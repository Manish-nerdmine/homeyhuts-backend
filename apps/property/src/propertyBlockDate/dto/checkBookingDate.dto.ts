import { Types } from 'mongoose';
import { IsMongoId, IsNotEmpty, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CheckBookingDateDto {
  @ApiProperty({ description: 'Start date for checking block dates', example: '2025-12-11' })
  @IsString()
  @IsNotEmpty()
  startDate: Date;

  @ApiProperty({ description: 'End date for checking block dates', example: '2025-12-15' })
  @IsString()
  @IsNotEmpty()
  endDate: Date;

  @ApiProperty({ description: 'Property ID to check block dates for' })
  @IsString()
  @IsMongoId()
  @IsNotEmpty()
  propertyId: Types.ObjectId;
}
