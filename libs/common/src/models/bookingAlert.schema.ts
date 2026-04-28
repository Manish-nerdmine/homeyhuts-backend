import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common';

export enum AlertType {
  PAYMENT_TIMEOUT = 'PAYMENT_TIMEOUT',
  WEBHOOK_NOT_RECEIVED = 'WEBHOOK_NOT_RECEIVED',
  STATUS_NOT_UPDATED = 'STATUS_NOT_UPDATED',
  DATES_NOT_BLOCKED = 'DATES_NOT_BLOCKED',
  NOTIFICATIONS_FAILED = 'NOTIFICATIONS_FAILED',
  REFUND_NOT_INITIATED = 'REFUND_NOT_INITIATED',
  CHANNEL_SYNC_FAILED = 'CHANNEL_SYNC_FAILED',
}

export enum AlertSeverity {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL',
}

export enum AlertStatus {
  OPEN = 'OPEN',
  ACKNOWLEDGED = 'ACKNOWLEDGED',
  RESOLVED = 'RESOLVED',
  AUTO_RESOLVED = 'AUTO_RESOLVED',
}

@Schema({ timestamps: true, collection: 'bookingAlerts' })
export class BookingAlertDocument extends Document {
  @Prop({ type: Types.ObjectId, ref: 'BookingDocument', required: true, index: true })
  bookingId: Types.ObjectId;

  @Prop({ type: String })
  formattedBookingId: string;

  @Prop({ type: String, enum: Object.values(AlertType), required: true })
  alertType: string;

  @Prop({ type: String, enum: Object.values(AlertSeverity), required: true })
  severity: string;

  @Prop({ type: String, enum: Object.values(AlertStatus), default: AlertStatus.OPEN })
  status: string;

  @Prop({ type: String })
  description: string;

  @Prop({ type: Object })
  bookingSnapshot: Record<string, any>;

  @Prop({ type: Object })
  razorpayVerification: Record<string, any>;

  @Prop({ type: [Object], default: [] })
  alertHistory: Array<{
    timestamp: Date;
    channel: string;
    recipient: string;
    status: string;
  }>;

  @Prop({ type: [Object], default: [] })
  retryHistory: Array<{
    timestamp: Date;
    action: string;
    status: string;
    error?: string;
  }>;

  @Prop({ type: Number, default: 0 })
  alertCount: number;

  @Prop({ type: Number, default: 0 })
  retryCount: number;

  @Prop({ type: Date })
  resolvedAt: Date;

  @Prop({ type: String })
  resolvedBy: string;

  @Prop({ type: String })
  resolutionNote: string;

  @Prop({ type: Types.ObjectId, ref: 'PropertyDocument' })
  propertyId: Types.ObjectId;

  @Prop({ type: String })
  propertyName: string;

  @Prop({ type: Types.ObjectId, ref: 'UserDocument' })
  userId: Types.ObjectId;

  @Prop({ type: String })
  guestName: string;

  @Prop({ type: String })
  guestPhone: string;

  @Prop({ type: String })
  guestEmail: string;
}

export const BookingAlertSchema = SchemaFactory.createForClass(BookingAlertDocument);

// Indexes for efficient querying
BookingAlertSchema.index({ alertType: 1, status: 1 });
BookingAlertSchema.index({ bookingId: 1, alertType: 1 }, { unique: true });
BookingAlertSchema.index({ createdAt: 1 });
BookingAlertSchema.index({ severity: 1, status: 1 });
