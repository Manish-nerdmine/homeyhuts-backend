import { Types } from 'mongoose';
import { SchemaTypes } from 'mongoose';
import { AbstractAdminDocument, PaymentLinkStatus } from '@app/common';
import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';

//Property Booking  Commission
@Schema({ timestamps: true, versionKey: false })
export class BookingPaymentLinkDocument extends AbstractAdminDocument {
  @Prop({ type: Number, required: true })
  amount: number;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'BookingDocument' })
  bookingId: Types.ObjectId;

  @Prop({ type: Object, required: true })
  paymentLinkData: Object;

  @Prop({
    type: String,
    enum: Object.values(PaymentLinkStatus),
    default: PaymentLinkStatus.CREATED,
  })
  paymentLinkStatus: string;
}

export const BookingPaymentLinkSchema = SchemaFactory.createForClass(BookingPaymentLinkDocument);
