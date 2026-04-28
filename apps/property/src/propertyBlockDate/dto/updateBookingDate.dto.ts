import { Types } from 'mongoose';
import { IsBoolean, IsEnum, IsMongoId, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { BlockType } from '@app/common';

export class UpdateBookingDateDto {
  @IsOptional()
  @IsEnum(BlockType)

  blockType?: BlockType;

  @IsString()
  @IsOptional()
  reason?: string;

  @IsString()
  @IsNotEmpty()
  startDate: Date;

  @IsString()
  @IsNotEmpty()
  endDate: Date;

  @IsString()
  @IsMongoId()
  @IsNotEmpty()
  propertyId: Types.ObjectId;

  @IsString()
  @IsMongoId()
  @IsOptional()
  bookingId?: Types.ObjectId;

  @IsOptional()
  @IsString()
  blockId?: string;
}
