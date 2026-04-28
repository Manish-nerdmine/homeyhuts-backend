import { Type } from 'class-transformer';
import { Types } from 'mongoose';
import { IsNumber, IsOptional, IsString, IsNotEmpty } from 'class-validator';

export class GetPropertyBookingDto {
  @IsString()
  @IsOptional()
  checkIn?: string;

  @IsString()
  @IsOptional()
  checkOut?: string;

  @IsString()
  @IsOptional()
  promo?: string;

  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  adults?: number;

  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  children?: number;

  @IsString()
  @IsOptional()
  b2bPrice?: string;
}


export class CreatePropertyBookingLeadDto {
  @IsString()
  @IsNotEmpty()
  propertyId: Types.ObjectId;


  @IsString()
  @IsNotEmpty()
  userId: Types.ObjectId;

  @IsString()
  @IsNotEmpty()
  checkInDate: Date;

  @IsString()
  @IsNotEmpty()
  checkOutDate: Date;

}
 