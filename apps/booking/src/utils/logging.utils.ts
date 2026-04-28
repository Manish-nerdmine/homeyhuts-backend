import { ClientProxy } from '@nestjs/microservices';
import { Logger } from '@nestjs/common';

export interface LogPropertyActivityDto {
    propertyId: string;
    user?: {
        userId?: string;
        name?: string;
        email?: string;
        phone?: string;
        role?: string;
        source?: string;
    };
    eventType: string;
    source: string;
    changes?: Record<string, any>;
    metadata?: Record<string, any>;
    description?: string;
}

export const emitPropertyActivityLog = (
    client: ClientProxy,
    payload: LogPropertyActivityDto,
) => {
    try {
        client.emit('logPropertyActivity', payload).subscribe({
            error: (err) => Logger.error('Error logging property activity (async):', err),
        });
    } catch (error) {
        Logger.error('Error logging property activity (sync):', error);
    }
};
