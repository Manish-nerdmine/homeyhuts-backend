import { IsBoolean, IsMongoId, IsNotEmpty, IsString } from 'class-validator';
import { Types } from 'mongoose';

export class CreateBookingCommissionDto {
  @IsString()
  @IsNotEmpty()
  amount: number;

  @IsString()
  @IsNotEmpty()
  value: Types.Decimal128;

  @IsBoolean()
  @IsNotEmpty()
  isPercentage: boolean;

  @IsString()
  @IsMongoId()
  @IsNotEmpty()
  commissionId: Types.ObjectId;

  @IsString()
  @IsMongoId()
  @IsNotEmpty()
  bookingId: Types.ObjectId;
}
