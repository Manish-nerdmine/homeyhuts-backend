import {
  IsArray,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Types } from 'joi';

export class CreateTripRating {
  // @IsString()
  // @IsOptional()
  // _id?: string;

  @IsString()
  @IsNotEmpty()
  bookingId: string;

  @IsNumber()
  @IsNotEmpty()
  @Min(1)
  @Max(5)
  rating: number;

  @IsString()
  @IsOptional()
  @MaxLength(1000)
  @MinLength(5)
  review?: string;

  @IsArray()
  @IsOptional()
  highlights?: string[];
}
