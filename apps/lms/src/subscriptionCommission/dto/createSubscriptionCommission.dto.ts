import { IsBoolean, IsDecimal, IsMongoId, IsNotEmpty, IsNumber, IsString } from 'class-validator';
import { Types } from 'mongoose';

export class CreateSubscriptionCommissionDto {
  @IsNumber()
  @IsNotEmpty()
  amount: number;

  @IsDecimal()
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
  subscriptionId: Types.ObjectId;
}
