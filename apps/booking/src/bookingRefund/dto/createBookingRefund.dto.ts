import {
  IsMongoId,
  IsNotEmpty,
  IsNotEmptyObject,
  IsObject,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Types } from 'mongoose';

export class CreateBookingRefundDto {
  @IsNotEmpty()
  @IsString()
  paymentId: string;

  @IsObject()
  @IsNotEmptyObject()
  @ValidateNested()
  refundData: object;

  @IsNotEmpty()
  @IsString()
  refundStatus: string;

  @IsString()
  @IsNotEmpty()
  @IsMongoId()
  bookingId: Types.ObjectId;
}
