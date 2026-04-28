import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
    BookingActivityLogDocument,
    BookingActivityEventType,
    BookingActivityStatus,
    BookingActivitySource,
    BookingActivityFailureReason,
    ErrorDetails,
    RequestResponseLog,
    RelatedEntities,
    DateRangeInfo,
} from '@app/common';

export interface LogActivityParams {
    eventType: BookingActivityEventType;
    activityStatus: BookingActivityStatus;
    source: BookingActivitySource;

    // Optional fields
    failureReason?: BookingActivityFailureReason;
    failureMessage?: string;
    errorDetails?: ErrorDetails;
    relatedEntities?: Partial<RelatedEntities>;
    dateRangeInfo?: Partial<DateRangeInfo>;
    requestResponseLog?: Partial<RequestResponseLog>;
    description?: string;
    metadata?: Record<string, any>;
    correlationId?: string;
    parentLogId?: Types.ObjectId;
    retryCount?: number;
    maxRetries?: number;
    nextRetryAt?: Date;
    ipAddress?: string;
    userAgent?: string;
}

@Injectable()
export class BookingActivityLogService {
    private readonly logger = new Logger(BookingActivityLogService.name);

    constructor(
        @InjectModel(BookingActivityLogDocument.name)
        private readonly bookingActivityLogModel: Model<BookingActivityLogDocument>,
    ) { }

    /**
     * Log a booking activity
     */
    async log(params: LogActivityParams): Promise<BookingActivityLogDocument> {
        try {
            const logEntry = new this.bookingActivityLogModel({
                eventType: params.eventType,
                activityStatus: params.activityStatus,
                source: params.source,
                failureReason: params.failureReason,
                failureMessage: params.failureMessage,
                errorDetails: params.errorDetails,
                relatedEntities: params.relatedEntities || {},
                dateRangeInfo: params.dateRangeInfo,
                requestResponseLog: params.requestResponseLog,
                description: params.description,
                metadata: params.metadata || {},
                correlationId: params.correlationId || this.generateCorrelationId(),
                parentLogId: params.parentLogId,
                retryCount: params.retryCount ?? 0,
                maxRetries: params.maxRetries,
                nextRetryAt: params.nextRetryAt,
                ipAddress: params.ipAddress,
                userAgent: params.userAgent,
            });

            return await logEntry.save();
        } catch (error) {
            this.logger.error(`Failed to log activity: ${error.message}`, error.stack);
            // Don't throw - logging should not break the main flow
            return null;
        }
    }

    /**
     * Log a successful operation
     */
    async logSuccess(
        eventType: BookingActivityEventType,
        source: BookingActivitySource,
        options: Omit<LogActivityParams, 'eventType' | 'activityStatus' | 'source'> = {},
    ): Promise<BookingActivityLogDocument> {
        return this.log({
            eventType,
            activityStatus: BookingActivityStatus.SUCCESS,
            source,
            ...options,
        });
    }

    /**
     * Log a failed operation
     */
    async logFailure(
        eventType: BookingActivityEventType,
        source: BookingActivitySource,
        failureReason: BookingActivityFailureReason,
        error?: Error | any,
        options: Omit<LogActivityParams, 'eventType' | 'activityStatus' | 'source' | 'failureReason'> = {},
    ): Promise<BookingActivityLogDocument> {
        const errorDetails: ErrorDetails = error ? {
            code: error.code || error.name,
            message: error.message,
            stack: error.stack,
            data: error.response?.data || error.data,
        } : undefined;

        return this.log({
            eventType,
            activityStatus: BookingActivityStatus.FAILED,
            source,
            failureReason,
            failureMessage: error?.message || options.failureMessage,
            errorDetails,
            ...options,
        });
    }

    /**
     * Log a Channex sync event
     */
    async logChannexSync(
        propertyId: Types.ObjectId,
        propertySerialId: number,
        success: boolean,
        options: {
            channexPropertyId?: string;
            startDate?: Date;
            endDate?: Date;
            affectedDates?: Date[];
            request?: any;
            response?: any;
            error?: Error;
            failureReason?: BookingActivityFailureReason;
            correlationId?: string;
        } = {},
    ): Promise<BookingActivityLogDocument> {
        const params: LogActivityParams = {
            eventType: BookingActivityEventType.CHANNEX_AVAILABILITY_SYNC,
            activityStatus: success ? BookingActivityStatus.SUCCESS : BookingActivityStatus.FAILED,
            source: BookingActivitySource.SYSTEM,
            relatedEntities: {
                propertyId,
                propertySerialId,
                channexPropertyId: options.channexPropertyId,
            },
            dateRangeInfo: {
                startDate: options.startDate,
                endDate: options.endDate,
                affectedDates: options.affectedDates,
            },
            requestResponseLog: {
                request: options.request,
                response: options.response,
            },
            correlationId: options.correlationId,
        };

        if (!success && options.error) {
            params.failureReason = options.failureReason || BookingActivityFailureReason.CHANNEX_SYNC_FAILED;
            params.failureMessage = options.error.message;
            params.errorDetails = {
                code: options.error.name || 'CHANNEX_ERROR',
                message: options.error.message,
                stack: options.error.stack,
            };
        }

        return this.log(params);
    }

    /**
     * Log a date block event
     */
    async logDateBlock(
        propertyId: Types.ObjectId,
        propertySerialId: number,
        eventType: BookingActivityEventType.DATE_BLOCK_CREATE | BookingActivityEventType.DATE_BLOCK_REMOVE | BookingActivityEventType.DATE_BLOCK_CHECK | BookingActivityEventType.DATE_OVERLAP_DETECTED,
        success: boolean,
        options: {
            bookingId?: Types.ObjectId;
            startDate?: Date;
            endDate?: Date;
            affectedDates?: Date[];
            error?: Error;
            failureReason?: BookingActivityFailureReason;
            correlationId?: string;
            metadata?: Record<string, any>;
        } = {},
    ): Promise<BookingActivityLogDocument> {
        const params: LogActivityParams = {
            eventType,
            activityStatus: success ? BookingActivityStatus.SUCCESS : BookingActivityStatus.FAILED,
            source: BookingActivitySource.SYSTEM,
            relatedEntities: {
                propertyId,
                propertySerialId,
                bookingId: options.bookingId,
            },
            dateRangeInfo: {
                startDate: options.startDate,
                endDate: options.endDate,
                affectedDates: options.affectedDates,
            },
            correlationId: options.correlationId,
            metadata: options.metadata,
        };

        if (!success && options.error) {
            params.failureReason = options.failureReason || BookingActivityFailureReason.DATE_ALREADY_BLOCKED;
            params.failureMessage = options.error.message;
            params.errorDetails = {
                code: options.error.name || 'DATE_BLOCK_ERROR',
                message: options.error.message,
                stack: options.error.stack,
            };
        }

        return this.log(params);
    }

    /**
     * Log a webhook event
     */
    async logWebhook(
        eventType: BookingActivityEventType.WEBHOOK_RECEIVED | BookingActivityEventType.WEBHOOK_PROCESSED,
        success: boolean,
        options: {
            bookingId?: Types.ObjectId;
            propertyId?: Types.ObjectId;
            propertySerialId?: number;
            webhookId?: string;
            request?: any;
            response?: any;
            error?: Error;
            failureReason?: BookingActivityFailureReason;
            correlationId?: string;
            source?: BookingActivitySource;
        } = {},
    ): Promise<BookingActivityLogDocument> {
        const params: LogActivityParams = {
            eventType,
            activityStatus: success ? BookingActivityStatus.SUCCESS : BookingActivityStatus.FAILED,
            source: options.source || BookingActivitySource.WEBHOOK,
            relatedEntities: {
                bookingId: options.bookingId,
                propertyId: options.propertyId,
                propertySerialId: options.propertySerialId,
                webhookId: options.webhookId,
            },
            requestResponseLog: {
                request: options.request,
                response: options.response,
            },
            correlationId: options.correlationId,
        };

        if (!success && options.error) {
            params.failureReason = options.failureReason || BookingActivityFailureReason.WEBHOOK_INVALID_PAYLOAD;
            params.failureMessage = options.error.message;
            params.errorDetails = {
                code: options.error.name || 'WEBHOOK_ERROR',
                message: options.error.message,
                stack: options.error.stack,
            };
        }

        return this.log(params);
    }

    /**
     * Log a notification event
     */
    async logNotification(
        type: 'email' | 'whatsapp' | 'push',
        success: boolean,
        options: {
            bookingId?: Types.ObjectId;
            propertyId?: Types.ObjectId;
            userId?: Types.ObjectId;
            request?: any;
            response?: any;
            error?: Error;
            correlationId?: string;
            description?: string;
        } = {},
    ): Promise<BookingActivityLogDocument> {
        const eventType = type === 'email'
            ? BookingActivityEventType.EMAIL_NOTIFICATION_SENT
            : type === 'whatsapp'
                ? BookingActivityEventType.WHATSAPP_NOTIFICATION_SENT
                : BookingActivityEventType.PUSH_NOTIFICATION_SENT;

        const failureReason = type === 'email'
            ? BookingActivityFailureReason.EMAIL_SEND_FAILED
            : type === 'whatsapp'
                ? BookingActivityFailureReason.WHATSAPP_SEND_FAILED
                : BookingActivityFailureReason.NOTIFICATION_FAILED;

        const params: LogActivityParams = {
            eventType,
            activityStatus: success ? BookingActivityStatus.SUCCESS : BookingActivityStatus.FAILED,
            source: BookingActivitySource.SYSTEM,
            relatedEntities: {
                bookingId: options.bookingId,
                propertyId: options.propertyId,
                userId: options.userId,
            },
            requestResponseLog: {
                request: options.request,
                response: options.response,
            },
            correlationId: options.correlationId,
            description: options.description,
        };

        if (!success && options.error) {
            params.failureReason = failureReason;
            params.failureMessage = options.error.message;
            params.errorDetails = {
                code: options.error.name || 'NOTIFICATION_ERROR',
                message: options.error.message,
                stack: options.error.stack,
            };
        }

        return this.log(params);
    }

    /**
     * Query logs by booking ID
     */
    async getLogsByBookingId(
        bookingId: Types.ObjectId,
        options: { limit?: number; skip?: number } = {},
    ): Promise<BookingActivityLogDocument[]> {
        return this.bookingActivityLogModel
            .find({ 'relatedEntities.bookingId': bookingId })
            .sort({ createdAt: -1 })
            .skip(options.skip || 0)
            .limit(options.limit || 100)
            .exec();
    }

    /**
     * Query logs by property ID
     */
    async getLogsByPropertyId(
        propertyId: Types.ObjectId,
        options: { limit?: number; skip?: number; eventType?: BookingActivityEventType } = {},
    ): Promise<BookingActivityLogDocument[]> {
        const query: any = { 'relatedEntities.propertyId': propertyId };
        if (options.eventType) {
            query.eventType = options.eventType;
        }

        return this.bookingActivityLogModel
            .find(query)
            .sort({ createdAt: -1 })
            .skip(options.skip || 0)
            .limit(options.limit || 100)
            .exec();
    }

    /**
     * Query failed logs
     */
    async getFailedLogs(
        options: {
            limit?: number;
            skip?: number;
            eventType?: BookingActivityEventType;
            failureReason?: BookingActivityFailureReason;
            startDate?: Date;
            endDate?: Date;
        } = {},
    ): Promise<BookingActivityLogDocument[]> {
        const query: any = { activityStatus: BookingActivityStatus.FAILED };

        if (options.eventType) {
            query.eventType = options.eventType;
        }
        if (options.failureReason) {
            query.failureReason = options.failureReason;
        }
        if (options.startDate || options.endDate) {
            query.createdAt = {};
            if (options.startDate) {
                query.createdAt.$gte = options.startDate;
            }
            if (options.endDate) {
                query.createdAt.$lte = options.endDate;
            }
        }

        return this.bookingActivityLogModel
            .find(query)
            .sort({ createdAt: -1 })
            .skip(options.skip || 0)
            .limit(options.limit || 100)
            .exec();
    }

    /**
     * Query logs by correlation ID (to see all related activities)
     */
    async getLogsByCorrelationId(correlationId: string): Promise<BookingActivityLogDocument[]> {
        return this.bookingActivityLogModel
            .find({ correlationId })
            .sort({ createdAt: 1 })
            .exec();
    }

    /**
     * Generate a unique correlation ID
     */
    private generateCorrelationId(): string {
        return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    }
}
