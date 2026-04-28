import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { DbLogDocument } from '@app/common';

export interface DbLogContext {
    bookingId?: string;
    userId?: string;
    propertyId?: string;
    correlationId?: string;
    eventType?: string;
}

@Injectable()
export class DbLogService {
    private readonly logger = new Logger(DbLogService.name);

    constructor(
        @InjectModel(DbLogDocument.name)
        private readonly dbLogModel: Model<DbLogDocument>,
    ) { }

    /**
     * Synchronously save a debug log entry
     * @param lineNumber - The line number where this log is placed
     * @param message - Description of what's happening at this line
     * @param data - Optional data payload to store
     * @param context - Optional context (bookingId, userId, propertyId, correlationId)
     */
    async save(
        lineNumber: number,
        message: string,
        data?: any,
        context?: DbLogContext,
    ): Promise<void> {
        try {
            await this.dbLogModel.create({
                methodName: 'createWebHook',
                lineNumber,
                message,
                data: data || {},
                bookingId: context?.bookingId,
                userId: context?.userId,
                propertyId: context?.propertyId,
                correlationId: context?.correlationId,
                eventType: context?.eventType,
            });
        } catch (error) {
            this.logger.error(`Failed to save dblog at line ${lineNumber}: ${error.message}`, error.stack);
        }
    }

    /**
     * Synchronously save a debug log entry with dynamically specified method name
     * @param methodName - The method name where this log is placed
     * @param lineNumber - The line number where this log is placed
     * @param message - Description of what's happening at this line
     * @param data - Optional data payload to store
     * @param context - Optional context (bookingId, userId, propertyId, correlationId)
     */
    async saveWithMethod(
        methodName: string,
        lineNumber: number,
        message: string,
        data?: any,
        context?: DbLogContext,
    ): Promise<void> {
        try {
            await this.dbLogModel.create({
                methodName,
                lineNumber,
                message,
                data: data || {},
                bookingId: context?.bookingId,
                userId: context?.userId,
                propertyId: context?.propertyId,
                correlationId: context?.correlationId,
                eventType: context?.eventType,
            });
        } catch (error) {
            this.logger.error(`Failed to save dblog at ${methodName}:${lineNumber}: ${error.message}`, error.stack);
        }
    }

    /**
     * Query logs by booking ID
     */
    async getLogsByBookingId(bookingId: string, limit = 100): Promise<DbLogDocument[]> {
        return this.dbLogModel
            .find({ bookingId })
            .sort({ createdAt: -1 })
            .limit(limit)
            .exec();
    }

    /**
     * Query logs by correlation ID
     */
    async getLogsByCorrelationId(correlationId: string): Promise<DbLogDocument[]> {
        return this.dbLogModel
            .find({ correlationId })
            .sort({ createdAt: 1 })
            .exec();
    }
}
