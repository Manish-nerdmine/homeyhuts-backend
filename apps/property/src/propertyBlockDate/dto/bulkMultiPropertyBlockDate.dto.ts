import { BlockType } from '@app/common';
import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsMongoId,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Types } from 'mongoose';

export class PropertySerialIdInput {
  @ApiProperty({ example: 12345 })
  @IsNumber()
  @IsNotEmpty()
  @Type(() => Number)
  propertySerialId: number;
}

export class PropertyIdInput {
  @ApiProperty({ example: '60d0fe4f5311236168a109ca' })
  @IsString()
  @IsMongoId()
  @IsNotEmpty()
  propertyId: Types.ObjectId;
}

export class BulkMultiPropertyBlockDateDto {
  @ApiProperty({
    description: 'Array of target properties defined by their propertySerialId',
    type: [PropertySerialIdInput],
    example: [{ propertySerialId: 1001 }, { propertySerialId: 1002 }],
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PropertySerialIdInput)
  @IsNotEmpty()
  properties: PropertySerialIdInput[];

  @ApiProperty({
    description: 'Type of block',
    enum: BlockType,
    example: BlockType.BLOCK,
  })
  @IsNotEmpty()
  @IsEnum(BlockType)
  blockType: BlockType;

  @ApiProperty({
    description: 'Reason for the block',
    required: false,
    example: 'Deep cleaning across multiple properties',
  })
  @IsString()
  @IsOptional()
  reason?: string;

  @ApiProperty({
    description: 'Array of date ranges to block. Each inner array is [startDate, endDate].',
    example: [
      ['2026-05-01', '2026-05-05'],
      ['2026-05-10', '2026-05-12'],
    ],
    type: [[Date]],
  })
  @IsArray()
  @IsArray({ each: true })
  @IsNotEmpty({ each: true })
  @Transform(({ value }) => {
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
}

export class BulkMultiPropertyUnblockDateDto {
  @ApiProperty({
    description: 'Array of target properties defined by their propertyId (ObjectId)',
    type: [PropertyIdInput],
    example: [
      { propertyId: '60d0fe4f5311236168a109ca' },
      { propertyId: '60d0fe4f5311236168a109cb' },
    ],
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PropertyIdInput)
  @IsNotEmpty()
  properties: PropertyIdInput[];

  @ApiProperty({
    description: 'Array of date ranges to unblock. Each inner array is [startDate, endDate].',
    example: [['2026-05-01', '2026-05-05']],
    type: [[Date]],
  })
  @IsArray()
  @IsNotEmpty({ each: true })
  @IsArray({ each: true })
  @Type(() => Date)
  dates: Date[][];
}
