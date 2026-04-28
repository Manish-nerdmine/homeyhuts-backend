import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateTripRating {
  @IsString()
  @IsOptional()
  @MaxLength(1000)
  @MinLength(5)
  review?: string;
}
