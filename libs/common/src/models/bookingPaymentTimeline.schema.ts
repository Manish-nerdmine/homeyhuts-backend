import { SchemaTypes, Types } from 'mongoose';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

import { AbstractAdminDocument } from '../database';

@Schema({ timestamps: true, versionKey: false })
export class BookingPaymentTimelineDocument extends AbstractAdminDocument {
  @Prop({ type: String })
  paymentId: string;

  @Prop({ type: String })
  paymentStatus: string;

  @Prop({ type: Object })
  paymentData: object;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'BookingDocument' })
  orderId: Types.ObjectId;
}

export const BookingPaymentTimelineSchema = SchemaFactory.createForClass(
  BookingPaymentTimelineDocument,
);
