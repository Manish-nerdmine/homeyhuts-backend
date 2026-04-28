import { IsEnum, IsMongoId, IsNotEmpty, IsString } from 'class-validator';
import { Types } from 'mongoose';
import { PdfType } from '@app/common';

export class ReceiptPDFDto {
  @IsString()
  @IsNotEmpty()
  @IsMongoId()
  bookingId: Types.ObjectId;

  @IsString()
  @IsNotEmpty()
  type: string;
}
