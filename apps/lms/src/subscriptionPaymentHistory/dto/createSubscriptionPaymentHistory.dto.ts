import {
  IsMongoId,
  IsNotEmpty,
  IsNotEmptyObject,
  IsObject,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Types } from 'mongoose';

export class CreateSubscriptionPaymentHistoryDto {
  @IsNotEmpty()
  @IsString()
  paymentId: string;

  @IsString()
  @IsNotEmpty()
  paymentStatus: string;

  @IsObject()
  @IsNotEmptyObject()
  @ValidateNested()
  paymentData: object;

  @IsString()
  @IsNotEmpty()
  @IsMongoId()
  subscriptionId: Types.ObjectId;
}
