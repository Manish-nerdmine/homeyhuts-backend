import { Types } from 'mongoose';
import { SchemaTypes } from 'mongoose';
import { AbstractAdminDocument } from '@app/common';
import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';

//Property Booking  Commission
@Schema({ timestamps: true, versionKey: false })
export class BookingCommissionDocument extends AbstractAdminDocument {
  @Prop({ type: String })
  amount: number;

  @Prop({ type: String })
  value: Types.Decimal128;

  @Prop({ type: Boolean, default: true })
  isPercentage: boolean;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'BookingMasterCommissionDocument' })
  commissionId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'BookingDocument' })
  bookingId: Types.ObjectId;
}

export const BookingCommissionSchema = SchemaFactory.createForClass(BookingCommissionDocument);
