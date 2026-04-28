import mongoose, { Types } from 'mongoose';
import { SchemaTypes } from 'mongoose';
import { AutoIncrementID } from '@typegoose/auto-increment';
import { AbstractAdminDocument, BookingStatus, ContactDetails, GuestDetails } from '@app/common';
import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false })
export class AttachmentFile {
  @Prop({ type: String, required: true })
  type: string;

  @Prop({ type: String, required: true })
  fileUrl: string;

  @Prop({ type: String, required: true })
  extension: string;

  @Prop({ type: String, required: true })
  name: string;
}

@Schema({ _id: false })
export class BookingLog {
  @Prop({ type: String, required: true })
  action: string; // 'created' | 'updated' | 'cancelled' | 'status_changed'

  @Prop({ type: String, required: false })
  previousStatus?: string;

  @Prop({ type: String, required: false })
  newStatus?: string;

  @Prop({ type: [String], required: false, default: [] })
  changedFields?: string[]; // e.g. ['checkInDate', 'totalAmount']

  @Prop({ type: Object, required: false })
  previousValues?: Record<string, any>;

  @Prop({ type: Object, required: false })
  newValues?: Record<string, any>;

  @Prop({ type: String, required: false })
  remarks?: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'UserDocument', required: false })
  updatedBy?: Types.ObjectId;

  @Prop({ type: Date, required: true, default: Date.now })
  timestamp: Date;
}

@Schema({ _id: false })
export class GSTDetails {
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

//Property Booking  Commission
@Schema({ timestamps: true, versionKey: false })
export class DirectOfflineBooking extends AbstractAdminDocument {
  @Prop({ type: Date, required: true })
  checkInDate: Date;

  @Prop({ type: Date, required: true })
  checkOutDate: Date;

  @Prop({ type: Object, required: true })
  bookingContactDetail: ContactDetails;

  @Prop({ type: String, required: false })
  bookingAgentName?: string;

  @Prop({ type: Object, required: true })
  guestDetails: GuestDetails;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'PropertyDocument' })
  propertyId: Types.ObjectId;

  @Prop({ type: Object, required: false })
  gstDetails?: GSTDetails;

  @Prop({
    type: SchemaTypes.Decimal128,
    required: true,
    set: (v) => mongoose.Types.Decimal128.fromString(v.toFixed(2)),
  })
  totalAmount: Types.Decimal128;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'UserDocument' })
  userId: Types.ObjectId;

  @Prop({ type: SchemaTypes.Double, default: 0 })
  tax: Types.Double;

  @Prop({
    type: SchemaTypes.Decimal128,
    required: false,
    set: (v) => mongoose.Types.Decimal128.fromString(v.toFixed(2)),
  })
  advanceAmount?: Types.Decimal128;

  @Prop({
    type: SchemaTypes.Decimal128,
    required: false,
    set: (v) => mongoose.Types.Decimal128.fromString(v.toFixed(2)),
  })
  balanceAmount?: Types.Decimal128;

  @Prop({ type: String, required: false, maxLength: 600 })
  internalNotes?: string;

  @Prop({ type: String, required: false, maxLength: 600 })
  notesForGuest?: string;

  @Prop({ type: Number, required: false })
  bookingId?: number;

  @Prop({ type: String, required: false })
  formattedBookingId?: string;

  @Prop({
    type: String,
    required: true,
    enum: Object.values(BookingStatus),
    default: BookingStatus.CREATED,
  })
  bookingStatus?: string;

  @Prop({ type: [{ type: Object }], required: false, default: [] })
  attachments?: AttachmentFile[];

  @Prop({ type: [{ type: Object }], required: false, default: [] })
  bookingLogs?: BookingLog[];
}

export type DirectOfflineBookingSchemaType = DirectOfflineBooking & mongoose.Document;

export interface DirectOfflineBookingModel extends mongoose.Model<DirectOfflineBooking> {
  getActive(): Promise<DirectOfflineBooking[]>;
}

export const DirectOfflineBookingSchema = SchemaFactory.createForClass(DirectOfflineBooking);

DirectOfflineBookingSchema.plugin(AutoIncrementID, {
  field: 'bookingId',
  startAt: 1000,
});

DirectOfflineBookingSchema.pre('save', async function (next) {
  if (this.bookingId && !this.formattedBookingId) {
    this.formattedBookingId = `HHM${this.bookingId}`;
  }
  next();
});

DirectOfflineBookingSchema.statics.getActive = async function (): Promise<DirectOfflineBooking[]> {
  return this.find({ status: true, deleted: false });
};
