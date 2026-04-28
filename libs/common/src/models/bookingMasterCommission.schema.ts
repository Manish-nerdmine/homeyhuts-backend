import { Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common';
import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';

export enum CommissionType {
  PAYMENT = 'payment',
  HOST = 'host',
  HOMEYHUTS = 'homeyhuts',
}

//Booking Master Commission
@Schema({ timestamps: true, versionKey: false })
export class BookingMasterCommissionDocument extends AbstractAdminDocument {
  @Prop({ type: String })
  name: string;

  @Prop({ type: String, enum: Object.values(CommissionType) })
  type: string;

  @Prop({ type: String, unique: true })
  code: string;

  @Prop({ type: Boolean, default: true })
  isPercentage: boolean;

  @Prop({ type: String })
  value: Types.Decimal128;

  @Prop({ type: String, default: 'INR' })
  currency: string;
}

export const BookingMasterCommissionSchema = SchemaFactory.createForClass(
  BookingMasterCommissionDocument,
);
