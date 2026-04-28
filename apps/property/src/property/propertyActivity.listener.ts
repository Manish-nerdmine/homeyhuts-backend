import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { OnEvent } from '@nestjs/event-emitter';
import { PropertyActivityLogDocument, PropertyActivityEventType } from '@app/common';

@Injectable()
export class PropertyActivityListener {
    private readonly logger = new Logger(PropertyActivityListener.name);

    constructor(
        @InjectModel(PropertyActivityLogDocument.name)
        private readonly propertyActivityLogModel: Model<PropertyActivityLogDocument>,
    ) { }

    @OnEvent('property.activity', { async: true })
    async handlePropertyActivityEvent(payload: any) {
        try {
            this.logger.log(`Processing property activity: ${payload.eventType} for property ${payload.propertyId}`);

            const log = new this.propertyActivityLogModel({
                propertyId: payload.propertyId,
                user: payload.user,
                eventType: payload.eventType,
                source: payload.source,
                changes: payload.changes,
                metadata: payload.metadata,
                description: payload.description,
            });

            await log.save();
            this.logger.log(`Success: Property activity saved for property ${payload.propertyId} (Event: ${payload.eventType})`);
        } catch (error) {
            this.logger.error(`Failed to log property activity: ${error.message}`, error.stack);
        }
    }
}
