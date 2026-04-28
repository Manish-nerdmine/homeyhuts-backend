import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsMongoId,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateTripRatingDto {
  @ApiProperty({ description: 'Booking identifier associated with the trip', example: '652f34a4624c4f13f085c23b' })
  @IsMongoId({ message: 'bookingId must be a valid MongoDB identifier' })
  @IsNotEmpty()
  bookingId!: string;

  @ApiProperty({ description: 'Numeric rating between 1 and 5', minimum: 1, maximum: 5, example: 4.5 })
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(1)
  @Max(5)
  rating!: number;

  @ApiPropertyOptional({ description: 'Optional textual review', maxLength: 1000, example: 'Great stay with stunning views.' })
  @IsOptional()
  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  review?: string;

  @ApiPropertyOptional({ description: 'Highlights selected by the guest', type: [String], example: ['cleanliness', 'location'] })
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  highlights?: string[];
}
