import mongoose, { SchemaTypes, Types } from 'mongoose';
import { AutoIncrementID } from '@typegoose/auto-increment';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

import { AbstractAdminDocument } from '../database';

import { ContactDetails } from './booking.schema';
import { PaymentStatus, PreferredLanguages, SubscriptionStatus } from '../constants';

export enum AppointmentStatus {
  CREATED = 'created',
  CANCELLED = 'cancelled',
  RESCHEDULED = 'rescheduled',
}

export enum Language {
  ENGLISH = 'en',
  HINDI = 'hi',
}

export interface ICancellationDetails {
  canceled_by: string;
  canceler_type: string;
  created_at: string;
  reason: string;
}

export interface IEventDetails {
  host: { name: string; email: string }[];
  name: string;
  user: { name: string; email: string };
}

export interface ICalendyWebhook {
  created_at: string;
  created_by: string;
  event: 'invitee.created' | 'invitee.canceled';
  payload: {
    cancel_url: string;
    cancellation: ICancellationDetails;
    created_at: string;
    email: string;
    event: string;
    first_name: string | null;
    invitee_scheduled_by: string | null;
    last_name: string | null;
    name: string;
    new_invitee: string | null;
    no_show: string | null;
    old_invitee: string | null;
    payment: string | null;
    questions_and_answers: {
      answer: string;
      position: number;
      question: string;
    }[];
    reconfirmation: string | null;
    reschedule_url: string;
    rescheduled: boolean;
    routing_form_submission: string | null;
    scheduled_event: {
      created_at: string;
      end_time: Date;
      event_guests: {
        created_at: string;
        email: string;
        updated_at: string;
      }[];
      event_memberships: {
        user: string;
        user_email: string;
        user_name: string;
      }[];
      event_type: string;
      invitees_counter: {
        total: number;
        active: number;
        limit: number;
      };
      location: {
        location: string | null;
        type: string;
      };
      meeting_notes_html: string | null;
      meeting_notes_plain: string | null;
      name: string;
      start_time: Date;
      status: string;
      updated_at: string;
      uri: string;
    };
    scheduling_method: string | null;
    status: string;
    text_reminder_number: string | null;
    timezone: string;
    tracking: {
      utm_campaign: string | null;
      utm_source: string | null;
      utm_medium: string | null;
      utm_content: string | null;
      utm_term: string | null;
      salesforce_uuid: string | null;
    };
    updated_at: string;
    uri: string;
  };
}

@Schema({ _id: false })
class SessionDetail {
  @Prop({ type: String })
  title: string;
}

@Schema({ _id: false })
class ChapterDetail {
  @Prop({ type: String })
  title: string;

  @Prop({ type: String })
  link: string;

  @Prop({ type: String })
  description: string;
}

@Schema({ timestamps: true, versionKey: false })
export class SessionDocument extends AbstractAdminDocument {
  @Prop({ type: SessionDetail })
  en: SessionDetail;

  @Prop({ type: SessionDetail })
  hi: SessionDetail;

  @Prop({ type: Number, default: 0 })
  sortOrder?: number;
}

export const SessionSchema = SchemaFactory.createForClass(SessionDocument);

@Schema({ timestamps: true, versionKey: false })
export class ChapterDocument extends AbstractAdminDocument {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'SessionDocument' })
  sessionId: Types.ObjectId;

  @Prop({ type: ChapterDetail })
  en: ChapterDetail;

  @Prop({ type: ChapterDetail })
  hi: ChapterDetail;

  @Prop({ type: Number, default: 0 })
  sortOrder?: number;
}

export const ChapterSchema = SchemaFactory.createForClass(ChapterDocument);

type ObjectType = {
  [key: string]: any;
};

export type SubscriptionDocumentType = SubscriptionDocument & Document;

@Schema({ timestamps: true, versionKey: false })
export class LiveSupportDates extends AbstractAdminDocument {
  @Prop({ type: Date })
  from: Date;

  @Prop({ type: Date })
  to: Date;

  @Prop({ type: Array, default: [] })
  extendHistory?: { from: Date; to: Date; extendedAt: Date }[];
}

@Schema({ timestamps: true, versionKey: false })
export class SubscriptionDocument extends AbstractAdminDocument {
  @Prop({
    type: Number,
  })
  subscriptionId: number;

  @Prop({
    type: String,
    virtual: true,
  })
  formattedSubscriptionId: string;

  @Prop({ type: Object, required: true })
  contactDetail: ContactDetails;

  @Prop({
    type: SchemaTypes.Decimal128,
    required: true,
    set: (v) => mongoose.Types.Decimal128.fromString(v.toFixed(2)),
  })
  subscriptionAmount: Types.Decimal128;

  @Prop({ type: String, enum: Object.values(SubscriptionStatus), default: 'created' })
  subscriptionStatus: string;

  @Prop({ type: Object, required: true })
  priceDetails: object;

  @Prop({ type: Object, required: false, default: null })
  orderData?: ObjectType;

  @Prop({ type: Object, required: false, default: null })
  paymentData?: ObjectType;

  @Prop({ type: String, enum: Object.values(PaymentStatus) })
  paymentStatus: string;

  @Prop({ type: String })
  paymentId: string;

  @Prop({ type: String })
  paymentMode: string;

  @Prop({ type: Date, default: new Date(), required: false })
  subscriptionDate: Date;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'UserDocument' })
  userId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'PromoCodeDocument', default: null, required: false })
  promoCodeId?: Types.ObjectId;

  @Prop({ type: Object, required: true })
  liveSupportDates: LiveSupportDates;

  @Prop({ type: String, enum: Object.values(PreferredLanguages), required: true })
  preferredLanguage: string;
}

export const SubscriptionSchema = SchemaFactory.createForClass(SubscriptionDocument);

SubscriptionSchema.plugin(AutoIncrementID, {
  field: 'subscriptionId',
  startAt: 1000,
});

SubscriptionSchema.pre('save', async function (next) {
  if (this.subscriptionId && !this.formattedSubscriptionId) {
    this.formattedSubscriptionId = `HH-BP${this.subscriptionId}`;
  }
  next();
});

@Schema({ timestamps: true, versionKey: false })
export class RescheduleDocument extends AbstractAdminDocument {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'AppointmentDocument' })
  appointmentId: Types.ObjectId;

  @Prop({ type: Object })
  from: {
    start_time: Date;
    end_time: Date;
  };

  @Prop({ type: Object })
  to?: {
    start_time: Date;
    end_time: Date;
  };

  @Prop({ type: String })
  reason?: string;

  @Prop({ type: Boolean, default: true })
  isLatest?: boolean;
}

export const RescheduleSchema = SchemaFactory.createForClass(RescheduleDocument);

@Schema({ timestamps: true, versionKey: false })
export class AppointmentDocument extends AbstractAdminDocument {
  @Prop({ type: String, unique: true, required: true })
  eventUri: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'UserDocument' })
  userId: Types.ObjectId;

  @Prop({ type: Date, required: true })
  start_time: Date;

  @Prop({ type: Date, required: true })
  end_time: Date;

  @Prop({ type: String, enum: Object.values(AppointmentStatus) })
  appointmentStatus: AppointmentStatus;

  @Prop({ type: String })
  cancelUrl: string;

  @Prop({ type: String })
  rescheduleUrl: string;

  @Prop({ type: Object })
  cancellationDetails?: ICancellationDetails;

  @Prop({ type: Object })
  eventDetails: IEventDetails;
}

export const AppointmentSchema = SchemaFactory.createForClass(AppointmentDocument);

@Schema({ timestamps: true, versionKey: false })
export class CalendlyEventDocument extends AbstractAdminDocument {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'AppointmentDocument' })
  appointmentId: Types.ObjectId;

  @Prop({ type: Object })
  data: ICalendyWebhook;
}

export const CalendlyEventSchema = SchemaFactory.createForClass(CalendlyEventDocument);

@Schema({ timestamps: true, versionKey: false })
export class ScheduleLinkDocument extends AbstractAdminDocument {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'UserDocument' })
  userId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'AppointmentDocument' })
  appoitmentId?: Types.ObjectId;

  @Prop({ type: String, enum: Object.values(Language) })
  language: Language;

  @Prop({ type: String, required: true })
  bookingUrl: string;

  @Prop({ type: Boolean, default: false })
  isUsed: boolean;
}

export const ScheduleLinkSchema = SchemaFactory.createForClass(ScheduleLinkDocument);
