import { Transform, Type } from 'class-transformer';
import { IsArray, IsMongoId, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { Types } from 'mongoose';

export class CreateManagingPriceDto {
  @IsNotEmpty()
  price: Types.Decimal128;

  @IsString()
  @IsNotEmpty()
  startDate: Date;

  @IsString()
  @IsNotEmpty()
  endDate: Date;

  @IsString()
  @IsNotEmpty()
  @IsMongoId()
  propertyId: Types.ObjectId;
}

export class GetAllPropertyPriceDto {
  @IsString()
  @IsNotEmpty()
  from: string;

  @IsString()
  @IsNotEmpty()
  to: string;

  @IsArray()
  @Transform(({ value }) => {
    if (Array.isArray(value)) return value;
    if (typeof value === 'string') return value.split(',');
    if (value == null) return [];
    throw new Error('Invalid propertyIds input');
  })
  @IsOptional()
  propertyIds: string[];
}
