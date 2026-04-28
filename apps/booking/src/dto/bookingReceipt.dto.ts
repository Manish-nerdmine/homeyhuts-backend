import { IsMongoId, IsNotEmpty, IsString } from 'class-validator';
import { Types } from 'mongoose';

export class ReceiptDto {
  @IsString()
  @IsNotEmpty()
  @IsMongoId()
  bookingId: Types.ObjectId;
}
