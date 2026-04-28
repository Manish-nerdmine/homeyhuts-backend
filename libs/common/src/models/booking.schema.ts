import {
  AbstractAdminDocument,
  BookingStatus,
  PaymentStatus,
  RefundStatus,
  PaymentType,
  BookedVia,
  BookingType
} from '@app/common';
import mongoose, { SchemaTypes, Types } from 'mongoose';
import { AutoIncrementID } from '@typegoose/auto-increment';
import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';

import { BookingGuestDocument } from './bookingGuest.schema';
import { BookingEmergencyNumberDocument } from './bookingEmergencyNo.schema';
import { CancellationPolicyType } from 'apps/booking/src/dto/createCancellation.dto';

@Schema({ _id: false })
export class GuestDetails {
  @Prop({ type: Number })
  adult: number;

  @Prop({ type: Number })
  children?: number;

  @Prop({ type: Number })
  infants?: number;

  @Prop({ type: Number })
  pets?: number;
}

@Schema({ _id: false })
export class ContactDetails {
  @Prop({ type: String })
  firstName: string;

  @Prop({ type: String })
  lastName?: string;

  @Prop({ type: String })
  countryCode: string;

  @Prop({ type: String })
  phone: string;

  @Prop({ type: String, lowercase: true, required: false })
  email?: string;
}

@Schema({ _id: false })
export class CancellationDetail {
  @Prop({
    type: Number,
  })
  cancellationId: number;

  @Prop({
    type: String,
  })
  cancellationReceiptId: string;

  @Prop({ type: String, required: true })
  cancellationType: string;

  @Prop({ type: String, required: false })
  reason: string;

  @Prop({
    type: SchemaTypes.Decimal128,
    required: true,
    set: (v) => mongoose.Types.Decimal128.fromString(v.toFixed(2)),
  })
  totalPaidAmount: Types.Decimal128;

  @Prop({
    type: SchemaTypes.Decimal128,
    required: true,
    set: (v) => mongoose.Types.Decimal128.fromString(v.toFixed(2)),
  })
  refundAmount: Types.Decimal128;

  @Prop({ type: String, required: true })
  cancellationPolicy: string;

  @Prop({ type: String, enum: Object.values(CancellationPolicyType) })
  cancellationPolicyType: string;

  @Prop({ type: Object, required: false })
  cancellationPriceDetails: object;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'UserDocument' })
  userId: Types.ObjectId;

  @Prop({ type: Date, required: true })
  cancellationDate: Date;

  @Prop({ type: Object, required: true })
  earningPayoutDetails: object;
}

@Schema({ _id: false })
export class UserPayoutsDetail {
  @Prop({
    type: String,
    required: true,
  })
  userType: string;

  @Prop({
    type: SchemaTypes.Decimal128,
    required: true,
    set: (v) => mongoose.Types.Decimal128.fromString(v.toFixed(2)),
  })
  amount: number;

  @Prop({ type: Number, required: true })
  percentage: number;

  @Prop({ type: Boolean, default: false })
  isPaid: boolean;

  @Prop({ type: Date, required: false, default: null })
  paidOn: Date;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'UserDocument', required: true })
  userId: Types.ObjectId;

  @Prop({ type: Boolean, default: true })
  status?: boolean;
}

@Schema({ _id: false })
export class GuestGSTDetails {
  @Prop({
    type: String,
    required: true,
  })
  gstNumber: string;

  @Prop({
    type: String,
    required: true,
  })
  gstCompanyName: string;
}

@Schema({_id: false})
export class TAGuestDetails {
  
  @Prop({ type: String, required: true })
  firstName: string;

  @Prop({ type: String, required: true })
  lastName: string;

  @Prop({ type: String, required: true })
  countryCode: string;

  @Prop({ type: String, required: true })
  phone: string;

  @Prop({ type: String, required: true })
  email: string;
}

@Schema({ _id: false })
export class ConfirmationPipeline {
  @Prop({ type: String, enum: ['PENDING', 'APPROVED', 'DECLINED',"EXPIRED", "CONFIRMED", "CANCELLED", "FAILED", 'PAYMENT_PENDING'], required: true })
  requestStatus: string;

  @Prop({ type: String, enum: ['HOST', 'HH'], required: true })
  requested: string;

  @Prop({ type: String,  required: false })
  paymentsLink?: string;

  @Prop({ type: String, required: false })
  reasons?: string;

  @Prop({ type: String, required: false })
  paymentsLinkExpireTime?: string;

  @Prop({ type: String, required: false })
  paymentStatus?: string;

  @Prop({ type: Date, default: Date.now })
  createdAt: Date;

  @Prop({ type: Date,  })
  updatedAt: Date;

  @Prop({ type: Date })
  deletedAt?: Date;

  @Prop({ type: Types.ObjectId, ref: 'User' })
  createdBy: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User' })
  updatedBy: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: false })
  deletedBy?: Types.ObjectId;
}

export const CancellationSchema = SchemaFactory.createForClass(CancellationDetail);

CancellationSchema.plugin(AutoIncrementID, {
  field: 'cancellationId',
  startAt: 1000,
});

CancellationSchema.pre('save', async function (next) {
  if (this.cancellationId && !this.cancellationReceiptId) {
    this.cancellationReceiptId = `CB${this.cancellationReceiptId}`;
  }
  next();
});

export type BookingDocumentType = BookingDocument & Document;

type ObjectType = {
  [key: string]: any;
};

@Schema({ timestamps: true, versionKey: false })
export class BookingDocument extends AbstractAdminDocument {
  @Prop({
    type: Number,
  })
  bookingId: number;

  @Prop({
    type: String,
    virtual: true,
  })
  formattedBookingId: string;

  @Prop({ type: Date, required: true })
  checkInDate: Date;

  @Prop({ type: Date, required: true })
  checkOutDate: Date;

  @Prop({ type: Date, required: true })
  checkInUtcDateTime: Date;

  @Prop({ type: Date, required: true })
  checkOutUtcDateTime: Date;

  @Prop({ type: Date, required: true, default: new Date() })
  bookingDate: Date;

  @Prop({
    type: SchemaTypes.Decimal128,
    required: true,
    set: (v) => mongoose.Types.Decimal128.fromString(v.toFixed(2)),
  })
  bookingAmount: Types.Decimal128;

  @Prop({ type: Object, required: true })
  priceDetails: object;

  @Prop({
    type: SchemaTypes.Decimal128,
    required: true,
    set: (v) => mongoose.Types.Decimal128.fromString(v.toFixed(2)),
  })
  commissionAmount: Types.Decimal128;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'PropertyDocument' })
  propertyId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'UserDocument' })
  userId: Types.ObjectId;

  @Prop({ type: String })
  cancellation: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'PromoCodeDocument', default: null, required: false })
  promoCodeId?: Types.ObjectId;

  @Prop({ type: Object, required: true })
  bookingContactDetail: ContactDetails; // Object

  @Prop({ type: String, required: false })
  bookingAgentName?: string;

  @Prop({ type: Object, required: true })
  guestDetails: GuestDetails;

  @Prop({ type: Object, required: false, default: null })
  bookingData?: ObjectType;

  @Prop({ type: Object, required: false, default: null })
  paymentData?: ObjectType;

  @Prop({ type: Object, required: false, default: null })
  refundData?: ObjectType;

  @Prop({ type: String, enum: Object.values(BookingStatus), default: 'created' })
  bookingStatus: string;

  @Prop({ type: String, enum: Object.values(BookingType), default: 'HH_BOOKING' })
  bookingType: string;

  @Prop({ type: String, enum: Object.values(PaymentStatus) })
  paymentStatus: string;

  @Prop({ type: String, enum: Object.values(RefundStatus) })
  refundStatus: string;

  @Prop({ type: [ConfirmationPipeline], default: [] })
  ConfirmationPipeline?: ConfirmationPipeline[];

  @Prop({ type: String })
  paymentId: string;

  @Prop({ type: String })
  paymentMode: string;

  @Prop({ type: String, enum: Object.values(PaymentType), default: 'razorpay' })
  paymentType: string;

  @Prop({ type: [BookingGuestDocument], default: [] })
  guestInformation: BookingGuestDocument[];

  @Prop({ type: [BookingEmergencyNumberDocument], default: [] })
  emergencyContactInformation: BookingEmergencyNumberDocument[];

  @Prop({ type: Object, required: false, default: {} })
  cancellationDetail: CancellationDetail;

  @Prop({
    type: String,
    virtual: true,
  })
  bookingReceiptId: string;

  @Prop({
    type: String,
    virtual: true,
  })
  bookingInvoicesId: string;

  @Prop({ type: String, enum: Object.values(BookedVia), default: BookedVia.WEBPLATFORM })
  bookedVia: string;

  @Prop({ type: Object, required: true })
  earningPayoutDetails: object;

  @Prop({ type: Array, required: true })
  userPayouts: UserPayoutsDetail[];

  @Prop({ type: Object, required: false, default: {} })
  guestGSTDetails: GuestGSTDetails;

  @Prop({ type: Object, required: false, default: {} })
  taGuestDetails?: TAGuestDetails;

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
  })
  balanceAmount: Types.Decimal128;

  @Prop({ type: String })
  guestNotes: string;

  @Prop({ type: String })
  internalNotes: string;

  @Prop({type: Boolean, default : false})
  isTANotication?: boolean

  @Prop({ type: Boolean, default: false })
  notificationsSent: boolean;

  @Prop({ type: Boolean, default: false })
  channelManagerSynced: boolean;

  @Prop({ type: Boolean, default: false })
  datesBlocked: boolean;

  @Prop({ type: Date })
  webhookReceivedAt: Date;

  @Prop({ type: [Object], default: [] })
  pipelineTimeline: Array<{
    step: string;
    timestamp: Date;
    status: string;
    error?: string;
  }>;
}

export const BookingSchema = SchemaFactory.createForClass(BookingDocument);

BookingSchema.plugin(AutoIncrementID, {
  field: 'bookingId',
  startAt: 1000,
});

BookingSchema.pre('save', async function (next) {
  const baseFormat = this.bookedVia === BookedVia.HHDIRECT ? 'HHD' : 'HH';

  if (this.bookingId && !this.formattedBookingId) {
    this.formattedBookingId = `${baseFormat}${this.bookingId}`;
    this.bookingReceiptId = `RC${this.bookingId}`;
    this.bookingInvoicesId = `INV${this.bookingId}`
  }
  next();
});
