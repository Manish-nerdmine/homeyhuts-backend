import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument } from '@app/common';
import { SchemaTypes, Types } from 'mongoose';

export type BookingActivityLogDocumentType = BookingActivityLogDocument & Document;

/**
 * Event Types - categorizes what kind of booking activity this is
 */
export enum BookingActivityEventType {
    // Booking lifecycle events
    BOOKING_CREATED = 'booking_created',
    BOOKING_CONFIRMED = 'booking_confirmed',
    BOOKING_CANCELLED = 'booking_cancelled',
    BOOKING_MODIFIED = 'booking_modified',
    BOOKING_REQUEST = 'booking_request',
    BOOKING_REQUEST_APPROVED = 'booking_request_approved',
    BOOKING_REQUEST_DECLINED = 'booking_request_declined',
    BOOKING_REQUEST_EXPIRED = 'booking_request_expired',

    // Date blocking events
    DATE_BLOCK_CHECK = 'date_block_check',
    DATE_BLOCK_CREATE = 'date_block_create',
    DATE_BLOCK_REMOVE = 'date_block_remove',
    DATE_OVERLAP_DETECTED = 'date_overlap_detected',

    // Channex/Channel Manager sync events
    CHANNEX_AVAILABILITY_SYNC = 'channex_availability_sync',
    CHANNEX_BOOKING_SYNC = 'channex_booking_sync',
    CHANNEX_PRICE_SYNC = 'channex_price_sync',
    CHANNEX_WEBHOOK_RECEIVED = 'channex_webhook_received',

    // Webhook & notification events
    WEBHOOK_RECEIVED = 'webhook_received',
    WEBHOOK_PROCESSED = 'webhook_processed',
    EMAIL_NOTIFICATION_SENT = 'email_notification_sent',
    WHATSAPP_NOTIFICATION_SENT = 'whatsapp_notification_sent',
    PUSH_NOTIFICATION_SENT = 'push_notification_sent',

    // Payment events
    PAYMENT_INITIATED = 'payment_initiated',
    PAYMENT_SUCCESS = 'payment_success',
    PAYMENT_FAILED = 'payment_failed',
    REFUND_INITIATED = 'refund_initiated',
    REFUND_SUCCESS = 'refund_success',
    REFUND_FAILED = 'refund_failed',

    // Cluster events
    CLUSTER_BLOCK_SYNC = 'cluster_block_sync',
    CLUSTER_PROPERTY_AFFECTED = 'cluster_property_affected',

    // General events
    API_REQUEST = 'api_request',
    VALIDATION_ERROR = 'validation_error',
    SYSTEM_ERROR = 'system_error',
}

/**
 * Status of the activity - did it succeed or fail?
 */
export enum BookingActivityStatus {
    SUCCESS = 'success',
    FAILED = 'failed',
    PENDING = 'pending',
    SKIPPED = 'skipped',
    PARTIAL = 'partial', // For cases where some operations succeed and some fail
}

/**
 * Source of the activity - where did this originate?
 */
export enum BookingActivitySource {
    WEBHOOK = 'webhook',
    API = 'api',
    ADMIN = 'admin',
    CRON = 'cron',
    SYSTEM = 'system',
    CHANNEX = 'channex',
    NEXTPAX = 'nextpax',
    OTA = 'ota',
    MANUAL = 'manual',
}

/**
 * Common failure reason categories
 */
export enum BookingActivityFailureReason {
    // Date related
    DATE_ALREADY_BLOCKED = 'date_already_blocked',
    DATE_OVERLAP_EXISTS = 'date_overlap_exists',
    INVALID_DATE_RANGE = 'invalid_date_range',
    DATE_IN_PAST = 'date_in_past',

    // Availability related
    PROPERTY_NOT_AVAILABLE = 'property_not_available',
    PROPERTY_NOT_FOUND = 'property_not_found',
    PROPERTY_INACTIVE = 'property_inactive',

    // Channex/Sync related
    CHANNEX_SYNC_FAILED = 'channex_sync_failed',
    CHANNEX_CONNECTION_ERROR = 'channex_connection_error',
    CHANNEX_API_ERROR = 'channex_api_error',
    CHANNEX_NOT_CONNECTED = 'channex_not_connected',

    // Webhook/Notification related
    WEBHOOK_TIMEOUT = 'webhook_timeout',
    WEBHOOK_INVALID_PAYLOAD = 'webhook_invalid_payload',
    NOTIFICATION_FAILED = 'notification_failed',
    EMAIL_SEND_FAILED = 'email_send_failed',
    WHATSAPP_SEND_FAILED = 'whatsapp_send_failed',

    // Payment related
    PAYMENT_GATEWAY_ERROR = 'payment_gateway_error',
    INSUFFICIENT_FUNDS = 'insufficient_funds',
    PAYMENT_TIMEOUT = 'payment_timeout',

    // Server/System related
    SERVER_ERROR = 'server_error',
    DATABASE_ERROR = 'database_error',
    TIMEOUT = 'timeout',
    NETWORK_ERROR = 'network_error',
    VALIDATION_FAILED = 'validation_failed',
    UNKNOWN_ERROR = 'unknown_error',

    // Booking related
    BOOKING_NOT_FOUND = 'booking_not_found',
    BOOKING_ALREADY_CANCELLED = 'booking_already_cancelled',
    BOOKING_ALREADY_CONFIRMED = 'booking_already_confirmed',

    // Cluster related
    CLUSTER_SYNC_FAILED = 'cluster_sync_failed',
    CLUSTER_PROPERTY_ERROR = 'cluster_property_error',
}

/**
 * Nested schema for storing detailed error information
 */
@Schema({ _id: false })
export class ErrorDetails {
    @Prop({ type: String, required: false })
    code?: string;

    @Prop({ type: String, required: false })
    message?: string;

    @Prop({ type: String, required: false })
    stack?: string;

    @Prop({ type: Object, required: false, default: {} })
    data?: Record<string, any>;
}

/**
 * Nested schema for request/response logging
 */
@Schema({ _id: false })
export class RequestResponseLog {
    @Prop({ type: Object, required: false, default: {} })
    request?: Record<string, any>;

    @Prop({ type: Object, required: false, default: {} })
    response?: Record<string, any>;

    @Prop({ type: Number, required: false })
    statusCode?: number;

    @Prop({ type: Number, required: false })
    durationMs?: number;
}

/**
 * Nested schema for related entities (booking, property, etc.)
 */
@Schema({ _id: false })
export class RelatedEntities {
    @Prop({ type: SchemaTypes.ObjectId, ref: 'BookingDocument', required: false })
    bookingId?: Types.ObjectId;

    @Prop({ type: Number, required: false })
    bookingSerialId?: number;

    @Prop({ type: SchemaTypes.ObjectId, ref: 'PropertyDocument', required: false })
    propertyId?: Types.ObjectId;

    @Prop({ type: Number, required: false })
    propertySerialId?: number;

    @Prop({ type: SchemaTypes.ObjectId, ref: 'UserDocument', required: false })
    userId?: Types.ObjectId;

    @Prop({ type: SchemaTypes.ObjectId, ref: 'PropertyClusterMappingDocument', required: false })
    clusterId?: Types.ObjectId;

    @Prop({ type: String, required: false })
    channexPropertyId?: string;

    @Prop({ type: String, required: false })
    webhookId?: string;

    @Prop({ type: String, required: false })
    transactionId?: string;
}

/**
 * Nested schema for date range information
 */
@Schema({ _id: false })
export class DateRangeInfo {
    @Prop({ type: Date, required: false })
    startDate?: Date;

    @Prop({ type: Date, required: false })
    endDate?: Date;

    @Prop({ type: [Date], required: false, default: [] })
    affectedDates?: Date[];
}

/**
 * Main BookingActivityLog Schema
 * Logs all booking-related activities for auditing and debugging
 */
@Schema({ timestamps: true, versionKey: false })
export class BookingActivityLogDocument extends AbstractAdminDocument {
    // Event identification
    @Prop({
        type: String,
        required: true,
        enum: Object.values(BookingActivityEventType),
        index: true
    })
    eventType: string;

    @Prop({
        type: String,
        required: true,
        enum: Object.values(BookingActivityStatus),
        index: true
    })
    activityStatus: string;

    @Prop({
        type: String,
        required: true,
        enum: Object.values(BookingActivitySource)
    })
    source: string;

    // Failure information (only populated on failures)
    @Prop({
        type: String,
        required: false,
        enum: Object.values(BookingActivityFailureReason),
        index: true
    })
    failureReason?: string;

    @Prop({ type: String, required: false })
    failureMessage?: string;

    @Prop({ type: ErrorDetails, required: false })
    errorDetails?: ErrorDetails;

    // Related entities
    @Prop({ type: RelatedEntities, required: false, default: {} })
    relatedEntities?: RelatedEntities;

    // Date range information (for date blocking events)
    @Prop({ type: DateRangeInfo, required: false })
    dateRangeInfo?: DateRangeInfo;

    // Request/response logging
    @Prop({ type: RequestResponseLog, required: false })
    requestResponseLog?: RequestResponseLog;

    // Description of the activity
    @Prop({ type: String, required: false })
    description?: string;

    // Additional metadata for any extra information
    @Prop({ type: Object, required: false, default: {} })
    metadata?: Record<string, any>;

    // Parent log reference (for tracking related activities)
    @Prop({ type: SchemaTypes.ObjectId, ref: 'BookingActivityLogDocument', required: false })
    parentLogId?: Types.ObjectId;

    // Correlation ID for grouping related logs
    @Prop({ type: String, required: false, index: true })
    correlationId?: string;

    // Retry information
    @Prop({ type: Number, required: false, default: 0 })
    retryCount?: number;

    @Prop({ type: Number, required: false })
    maxRetries?: number;

    @Prop({ type: Date, required: false })
    nextRetryAt?: Date;

    // IP address for tracking source
    @Prop({ type: String, required: false })
    ipAddress?: string;

    // User agent for tracking source
    @Prop({ type: String, required: false })
    userAgent?: string;
}

export const BookingActivityLogSchema = SchemaFactory.createForClass(
    BookingActivityLogDocument,
);

// Add compound indexes for common queries
BookingActivityLogSchema.index({ eventType: 1, activityStatus: 1, createdAt: -1 });
BookingActivityLogSchema.index({ 'relatedEntities.bookingId': 1, createdAt: -1 });
BookingActivityLogSchema.index({ 'relatedEntities.propertyId': 1, createdAt: -1 });
BookingActivityLogSchema.index({ 'relatedEntities.propertySerialId': 1, createdAt: -1 });
BookingActivityLogSchema.index({ correlationId: 1, createdAt: -1 });
BookingActivityLogSchema.index({ failureReason: 1, createdAt: -1 });
BookingActivityLogSchema.index({ createdAt: -1 }); // For TTL or time-based queries
