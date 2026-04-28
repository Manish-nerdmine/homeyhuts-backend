import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { OtherOTALogDocument } from '@app/common/models/otherOTALog.schema';

export interface OtherOTALogEntry {
    method: string;
    step: string;
    message: string;
    data?: Record<string, any>;
    sourceBookingId?: string;
    propertyId?: string;
    level?: 'info' | 'warn' | 'error';
}

@Injectable()
export class OtherOTALogRepository {
    private readonly logger = new Logger(OtherOTALogRepository.name);

    constructor(
        @InjectModel(OtherOTALogDocument.name)
        private readonly logModel: Model<OtherOTALogDocument>,
    ) { }

    /**
     * Fire-and-forget DB log — does NOT block the main flow.
     */
    log(entry: OtherOTALogEntry): void {
        this.logModel
            .create({ level: 'info', ...entry })
            .catch((err) => this.logger.error('Failed to write OtherOTALog', err));
    }

    
}
