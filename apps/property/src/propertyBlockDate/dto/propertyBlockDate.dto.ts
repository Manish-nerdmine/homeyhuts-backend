import { BlockType } from '@app/common';
import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsDate,
  IsEnum,
  IsMongoId,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
} from 'class-validator';
import { Types } from 'mongoose';

export class CreatePropertyBlockDateDto {
  @IsNotEmpty()
  @IsEnum(BlockType)
  blockType: BlockType;

  @IsString()
  @IsOptional()
  reason?: string;

  @IsString()
  @IsOptional()
  blockId?: string;

  @IsArray()
  @IsNotEmpty()
  dates: Date[];

  @IsNumber()
  @IsNotEmpty()
  @Type(() => Number)
  propertySerialId: number;

  @IsString()
  @IsMongoId()
  @IsOptional()
  bookingId?: Types.ObjectId;
}

export class CreatePropertyBlockDateRangeDto {
  @IsNotEmpty()
  @IsEnum(BlockType)
  blockType: BlockType;

  @IsString()
  @IsOptional()
  reason?: string;

  @IsString()
  @IsOptional()
  blockId?: string;

  @IsArray()
  @IsNotEmpty({ each: true })
  @IsArray({ each: true })
  @Type(() => Date)
  dates: Date[][];

  @IsNumber()
  @IsNotEmpty()
  @Type(() => Number)
  propertySerialId: number;

  @IsOptional()
  @IsString()
  propertyId?: Types.ObjectId;

  @IsString()
  @IsMongoId()
  @IsOptional()
  bookingId?: Types.ObjectId;
}

export class DeletePropertyBlockDateDto {
  @IsArray()
  @IsNotEmpty()
  dates: Date[];

  @IsString()
  @IsMongoId()
  @IsNotEmpty()
  propertyId: Types.ObjectId;
}

export class DeletePropertyBlockDateRangeDto {
  @IsArray()
  @IsNotEmpty({ each: true })
  @IsArray({ each: true })
  @Type(() => Date)
  dates: Date[][];

  @IsMongoId()
  propertyId: Types.ObjectId;
}

export class CreatePropertyBulkAvailabilityDto {
  @IsNotEmpty()
  @IsEnum(BlockType)
  blockType: BlockType;

  @IsString()
  @IsOptional()
  reason?: string;

  @IsArray()
  @IsNotEmpty()
  dates: Date[];

  @IsString()
  @IsMongoId()
  @IsNotEmpty()
  propertyId: Types.ObjectId;
}

export class UpdateBlockDateReasonsDto {
  @IsString()
  @IsNotEmpty()
  reason: string;

  @IsString()
  blockIds: string;
}

export class UpdateBlockDateReasonsByIdDto {
  @IsString()
  @IsNotEmpty()
  reason: string;

  @IsString()
  blockId: string;
}

export class BlockDateReasonUpdateDto {
  @ApiProperty({
    description: 'Reason for blocking the dates',
    example: 'Property maintenance scheduled',
    required: true,
    type: String,
  })
  @IsString()
  @IsNotEmpty()
  reason: string;

  @ApiProperty({
    description: 'Array of date ranges to block. Each inner array represents a contiguous block of dates.',
    example: [
      ['2025-12-25', '2025-12-26', '2025-12-27'],
      ['2025-12-31', '2026-01-01'],
    ],
    required: true,
    type: [[Date]],
    isArray: true,
  })
  @IsArray()
  @IsArray({ each: true })
  @IsNotEmpty({ each: true })
  @Transform(({ value }) => {
    // Sanitize date strings by trimming whitespace before converting to Date
    if (Array.isArray(value)) {
      return value.map((dateArray: any) => {
        if (Array.isArray(dateArray)) {
          return dateArray.map((date: any) => {
            if (typeof date === 'string') {
              return new Date(date.trim());
            }
            return date instanceof Date ? date : new Date(date);
          });
        }
        return dateArray;
      });
    }
    return value;
  })
  dates: Date[][];

  @ApiProperty({
    description: 'Unique serial ID of the property to update block dates for',
    example: 12345,
    required: true,
    type: Number,
  })
  @IsNumber()
  @IsNotEmpty()
  @Type(() => Number)
  propertySerialId: number;
}
