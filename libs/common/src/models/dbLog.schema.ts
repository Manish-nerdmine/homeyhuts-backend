import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument } from '@app/common/database';

export type DbLogDocumentType = DbLogDocument & Document;

/**
 * DbLog Schema - Stores line-by-line code execution traces for debugging
 */
@Schema({ timestamps: true, versionKey: false, collection: 'dblogs' })
export class DbLogDocument extends AbstractAdminDocument {
    @Prop({ type: String, required: true, index: true })
    methodName: string;

    @Prop({ type: Number, required: true })
    lineNumber: number;

    @Prop({ type: String, required: true })
    message: string;

    @Prop({ type: Object, required: false, default: {} })
    data?: Record<string, any>;

    @Prop({ type: String, required: false, index: true })
    correlationId?: string;

    @Prop({ type: String, required: false, index: true })
    bookingId?: string;

    @Prop({ type: String, required: false })
    userId?: string;

    @Prop({ type: String, required: false })
    propertyId?: string;

    @Prop({ type: String, required: false })
    eventType?: string;
}

export const DbLogSchema = SchemaFactory.createForClass(DbLogDocument);

// Add indexes for common queries
DbLogSchema.index({ methodName: 1, createdAt: -1 });
DbLogSchema.index({ bookingId: 1, createdAt: -1 });
DbLogSchema.index({ correlationId: 1, createdAt: -1 });
DbLogSchema.index({ createdAt: -1 });
