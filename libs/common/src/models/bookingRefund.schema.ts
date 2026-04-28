import { SchemaTypes, Types } from 'mongoose';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

import { AbstractAdminDocument } from '../database';
import { RefundStatus } from '../constants';

@Schema({ timestamps: true, versionKey: false })
export class BookingRefundDocument extends AbstractAdminDocument {
  @Prop({ type: String })
  paymentId: string;

  @Prop({ type: Object })
  refundData: object;

  @Prop({ type: String, enum: Object.values(RefundStatus) })
  refundStatus: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'BookingDocument' })
  bookingId: Types.ObjectId;
}

export const BookingRefundSchema = SchemaFactory.createForClass(BookingRefundDocument);
