import { AbstractAdminDocument } from '@app/common';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, SchemaTypes, Types } from 'mongoose';

export type PropertyActivityLogDocumentType = PropertyActivityLogDocument & Document;

/**
 * Event Types - categorizes what kind of property activity this is
 */
export enum PropertyActivityEventType {
    // Property Lifecycle
    PROPERTY_CREATED = 'property_created',
    PROPERTY_UPDATED = 'property_updated',
    PROPERTY_DELETED = 'property_deleted',
    BOOKING = 'booking',

    // Status Changes
    STATUS_CHANGED = 'status_changed', // draft, pending, active, etc.

    // Availability & Pricing
    AVAILABILITY_UPDATED = 'availability_updated', // Block dates added/removed
    PRICING_UPDATED = 'pricing_updated',

    // Channel Manager
    CHANNEL_CONNECTION_UPDATED = 'channel_connection_updated',
    CHANNEL_MANAGER_SYNC = 'channel_manager_sync',
    CHANNEL_MANAGER_RATE_PLAN_UPDATE = 'channel_manager_rate_plan_update',
    CHANNEL_MANAGER_CALENDAR_UPDATE = 'channel_manager_calendar_update',
    CHANNEL_MANAGER_PROPERTY_CREATED = 'channel_manager_property_created',
    CHANNEL_MANAGER_RATE_PLAN_CREATED = 'channel_manager_rate_plan_created',

    // Plan
    PLAN_UPDATED = 'plan_updated',
}

/**
 * Source of the activity
 */
export enum PropertyActivitySource {
    ADMIN = 'admin',
    HOST = 'host',
    SYSTEM = 'system',
    CHANNEL_MANAGER = 'channel_manager',
    BOOKING_SERVICE = 'booking_service',
}

@Schema({ _id: false })
export class ActivityUser {
    @Prop({ type: SchemaTypes.ObjectId })
    userId?: Types.ObjectId;

    @Prop({ type: String })
    name?: string;

    @Prop({ type: String })
    email?: string;

    @Prop({ type: String })
    phone?: string;

    @Prop({ type: String })
    role?: string;
}

@Schema({ timestamps: true, versionKey: false })
export class PropertyActivityLogDocument extends AbstractAdminDocument {
    @Prop({ type: SchemaTypes.ObjectId, ref: 'PropertyDocument', required: true, index: true })
    propertyId: Types.ObjectId;

    @Prop({ type: ActivityUser, required: false })
    user?: ActivityUser;

    @Prop({
        type: String,
        required: true,
        enum: Object.values(PropertyActivityEventType),
        index: true
    })
    eventType: string;

    @Prop({
        type: String,
        required: true,
        enum: Object.values(PropertyActivitySource)
    })
    source: string;

    // Stores the details of what changed (diff)
    @Prop({ type: Object, required: false })
    changes?: Record<string, any>;

    // Additional metadata
    @Prop({ type: Object, required: false })
    metadata?: Record<string, any>;

    @Prop({ type: String, required: false })
    description?: string;
}

export const PropertyActivityLogSchema = SchemaFactory.createForClass(PropertyActivityLogDocument);

// Compound indexes
PropertyActivityLogSchema.index({ propertyId: 1, createdAt: -1 });
PropertyActivityLogSchema.index({ eventType: 1, createdAt: -1 });
PropertyActivityLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 2592000 }); // 30 days retention
