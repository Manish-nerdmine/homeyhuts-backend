import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsMongoId, IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class UpdateTripRatingDto {
  @ApiPropertyOptional({ description: 'Updated rating value between 1 and 5', minimum: 1, maximum: 5, example: 4 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(1)
  @Max(5)
  rating?: number;

  @ApiPropertyOptional({ description: 'Updated review text', maxLength: 1000 })
  @IsNotEmpty()
  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  review?: string;

  @ApiPropertyOptional({ description: 'Updated highlight tags', type: [String], example: ['hospitality', 'cleanliness'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  highlights?: string[];

  @ApiPropertyOptional({ description: 'Optionally re-associate with another booking', example: '652f34a4624c4f13f085c23b' })
  @IsOptional()
  @IsMongoId({ message: 'bookingId must be a valid MongoDB identifier' })
  bookingId?: string;
}
