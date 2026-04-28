import {
  IsString,
  IsNotEmpty,
  MaxLength,
  IsNumber,
  IsOptional,
  IsMongoId,
  MinLength,
} from 'class-validator';
import { Types } from 'mongoose';

export class CreateLmsPromocodeDto {
  @IsNotEmpty()
  @IsString()
  @MaxLength(50)
  name: string;

  @IsNotEmpty()
  @IsString()
  @MaxLength(15)
  @MinLength(3)
  code: string;

  @IsNotEmpty()
  @IsNumber()
  discounts: number;

  @IsNotEmpty()
  @IsString()
  startDate: string;

  @IsNotEmpty()
  @IsString()
  endDate: string;

  @IsString()
  @IsMongoId()
  @IsOptional()
  promoId?: Types.ObjectId;
}
