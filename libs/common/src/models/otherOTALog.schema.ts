import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument } from '@app/common/database';

export type OtherOTALogDocumentType = OtherOTALogDocument & Document;

@Schema({ timestamps: true, versionKey: false, collection: 'other_ota_logs' })
export class OtherOTALogDocument extends AbstractAdminDocument {
    /** The service/repository method name, e.g. 'updateBookingFromCM' */
    @Prop({ type: String, required: true, index: true })
    method: string;

    /** Short step identifier, e.g. 'PAYLOAD_RECEIVED', 'DB_UPDATE', 'UNBLOCK_DATES' */
    @Prop({ type: String, required: true })
    step: string;

    /** Human-readable description of what happened */
    @Prop({ type: String, required: true })
    message: string;

    /** Any payload, query, or result data to attach for debugging */
    @Prop({ type: Object, required: false, default: {} })
    data?: Record<string, any>;

    /** The OTA source booking ID (e.g. Booking.com reservation ID) */
    @Prop({ type: String, required: false, index: true })
    sourceBookingId?: string;

    /** The property ID this log relates to */
    @Prop({ type: String, required: false, index: true })
    propertyId?: string;

    /** Log severity level */
    @Prop({ type: String, enum: ['info', 'warn', 'error'], default: 'info' })
    level: 'info' | 'warn' | 'error';
}

export const OtherOTALogSchema = SchemaFactory.createForClass(OtherOTALogDocument);

OtherOTALogSchema.index({ sourceBookingId: 1, createdAt: -1 });
OtherOTALogSchema.index({ method: 1, createdAt: -1 });
OtherOTALogSchema.index({ createdAt: -1 });
