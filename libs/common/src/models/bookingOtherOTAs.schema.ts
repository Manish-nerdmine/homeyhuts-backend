import mongoose, { Types } from 'mongoose';
import { SchemaTypes } from 'mongoose';
import {
  AbstractAdminDocument,
  BookingStatus,
  ContactDetails,
  GuestDetails,
  OtherOTASource,
  UserPayoutsDetail,
} from '@app/common';
import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false })
export class PriceDetails {
  @Prop({ type: Number, required: true })
  totalAmount: number;

  @Prop({ type: Number, required: true })
  homeyhutsFees: number;

  @Prop({ type: Number, required: true })
  ownerPayout: number;
}

@Schema({ _id: false })
export class CancellationPriceDetails {
  @Prop({ type: Number, required: true })
  homeyhutsFees: number;

  @Prop({ type: Number, required: true })
  ownerPayout: number;
}

//Property Booking  Commission
@Schema({ timestamps: true, versionKey: false })
export class BookingOtherOTADocument extends AbstractAdminDocument {
  @Prop({ type: Date, required: true })
  checkInDate: Date;

  @Prop({ type: Date, required: true })
  checkOutDate: Date;

  @Prop({ type: Object, required: true })
  bookingContactDetail: ContactDetails;

  @Prop({ type: Object, required: true })
  guestDetails: GuestDetails;

  @Prop({ type: Object, required: true })
  priceDetails: PriceDetails;

  @Prop({ type: Object, required: false })
  cancellationPriceDetails: CancellationPriceDetails;

  @Prop({ type: String })
  source: string;

  @Prop({ type: String })
  sourceBookingId: string;

  @Prop({ type: String, required: false })
  sourceBookingUrl?: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'PropertyDocument' })
  propertyId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'UserDocument' })
  userId: Types.ObjectId;

  @Prop({ type: Array, required: false })
  userPayouts?: UserPayoutsDetail[];

  @Prop({
    type: SchemaTypes.Decimal128,
    required: true,
    set: (v) => mongoose.Types.Decimal128.fromString(v.toFixed(2)),
  })
  paidAmount: Types.Decimal128;

  @Prop({
    type: SchemaTypes.Decimal128,
    required: true,
    set: (v) => mongoose.Types.Decimal128.fromString(v.toFixed(2)),
    default: 0,
  })
  balanceAmount: Types.Decimal128;

  @Prop({ type: String, enum: Object.values(BookingStatus), default: BookingStatus.SUCCESS })
  bookingStatus: string;

  @Prop({ type: String, required: false })
  channelManagerBookingId?: string;

  @Prop({ type: String, required: false })
  notes?: string;
}

export const BookingOtherOTASchema = SchemaFactory.createForClass(BookingOtherOTADocument);
