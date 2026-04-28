import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument } from '../database';
import { SchemaTypes, Types } from 'mongoose';

@Schema({ timestamps: true, versionKey: false })
export class BookingPaymentDocument extends AbstractAdminDocument {
  @Prop({ type: String })
  paymentStatus?: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'BookingDocument' })
  orderId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'BookingDocument' })
  bookingId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'UserDocument' })
  userId: Types.ObjectId;

  @Prop({ type: Object, required: true })
  paymentDataCollected: object;
}

export const BookingPaymentSchema = SchemaFactory.createForClass(BookingPaymentDocument);
