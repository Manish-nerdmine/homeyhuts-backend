import { IsMongoId, IsNumber, IsOptional, IsString } from 'class-validator';
import { Types } from 'mongoose';

export class UpdatePayoutAmountDto {
  @IsMongoId()
  @IsString()
  bookingId: Types.ObjectId;

  @IsNumber()
  @IsOptional()
  totalAmount: number;

  @IsNumber()
  @IsOptional()
  homeyhutsFees?: number;

  @IsNumber()
  @IsOptional()
  ownerPayout?: number;
}
