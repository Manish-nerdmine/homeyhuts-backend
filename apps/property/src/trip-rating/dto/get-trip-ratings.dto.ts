import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsMongoId,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  Min,
  MinLength,
} from 'class-validator';

export class GetTripRatingsQueryDto {
  @ApiPropertyOptional({ description: 'Pagination page number (1-indexed)', default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  page?: number = 1;

  @ApiPropertyOptional({ description: 'Number of records per page', default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 10;

  @ApiPropertyOptional({ description: 'Filter by exact rating value', minimum: 1, maximum: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(1)
  @Max(5)
  rating?: number;

  @ApiPropertyOptional({ description: 'Filter ratings greater than or equal to this value', minimum: 1, maximum: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(1)
  @Max(5)
  minRating?: number;

  @ApiPropertyOptional({ description: 'Filter ratings less than or equal to this value', minimum: 1, maximum: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(1)
  @Max(5)
  maxRating?: number;

  @ApiPropertyOptional({ description: 'Filter by booking identifier', example: '652f34a4624c4f13f085c23b' })
  @IsOptional()
  @IsMongoId({ message: 'bookingId must be a valid MongoDB identifier' })
  bookingId?: string;

  @ApiPropertyOptional({ description: 'Filter by reviewer (user) identifier', example: '652f34a4624c4f13f085c23b' })
  @IsOptional()
  @IsMongoId({ message: 'userId must be a valid MongoDB identifier' })
  userId?: string;

  @ApiPropertyOptional({ description: 'Filter by highlight tags', type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  highlights?: string[];

  @ApiPropertyOptional({ description: 'Sort field', enum: ['ratedOn', 'rating'] })
  @IsOptional()
  @IsIn(['ratedOn', 'rating'])
  sortBy?: 'ratedOn' | 'rating';

  @ApiPropertyOptional({ description: 'Sort direction', enum: ['asc', 'desc'], default: 'desc' })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc';

  @ApiPropertyOptional({ description: 'Include soft deleted ratings', default: false })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  includeDeleted?: boolean;

  @ApiPropertyOptional({ description: 'Exclude attributes from response',example: ['deletedAt','createdAt','updatedAt','deleted','bookingId','propertyId'], type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  excludeAttributes?: string[];
}
