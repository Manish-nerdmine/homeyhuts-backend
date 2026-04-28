import { ApiTags } from '@nestjs/swagger';
import { Controller, Post, Body, UseGuards, Logger } from '@nestjs/common';

import { WebHookService } from './webHook.service';
import { RazorpayAuthGuard } from '@app/common/auth/razorpay-auth.guard';
import { RazorpayEvent } from './razorpayEvent.contracts';
import { MutexService } from '@app/common';
import { DbLogService } from '../dbLog/dbLog.service';

@ApiTags('Webhook')
@Controller('webhook')
export class WebHookController {
  private readonly logger = new Logger(WebHookController.name);

  constructor(
    private readonly webHookService: WebHookService,
    private readonly mutexService: MutexService,
    private readonly dbLogService: DbLogService,
  ) { }

  @Post('/razorpay')
  @UseGuards(RazorpayAuthGuard)
  async createWebHook(@Body() data: RazorpayEvent) {
    const startTime = Date.now();
    const bookingId =
      data?.payload?.payment?.entity?.notes?.bookingId ||
      (data?.payload as any)?.payment_link?.entity?.notes?.bookingId;

    // If we have a bookingId, use distributed lock to prevent race conditions
    if (bookingId) {
      const lockKey = `webhook:booking:${bookingId}`;
      this.dbLogService.save(20, 'Mutex: Attempting to acquire lock controller', { lockKey, event: data?.event }, { bookingId });

      try {
        const lockAcquireStart = Date.now();
        const result = await this.mutexService.withLock(
          lockKey,
          async () => {
            const lockAcquireTime = Date.now() - lockAcquireStart;
            this.dbLogService.save(21, 'Mutex: Lock acquired successfully', {
              lockKey,
              lockAcquireTimeMs: lockAcquireTime
            }, { bookingId });

            const processingStart = Date.now();
            const webhookResult = await this.webHookService.createWebHook(data);
            const processingTime = Date.now() - processingStart;

            this.dbLogService.save(22, 'Mutex: Webhook processing complete', {
              lockKey,
              processingTimeMs: processingTime
            }, { bookingId });
            return webhookResult;
          },
          30000, // 30 second TTL
        );

        const totalTime = Date.now() - startTime;
        this.dbLogService.save(23, 'Mutex: Lock released successfully', {
          lockKey,
          totalTimeMs: totalTime
        }, { bookingId });
        return result;
      } catch (error) {
        const isResourceLocked = error?.message?.includes('Resource is locked') ||
          error?.name === 'ResourceLockedError';
        const isQuorumError = error?.message?.includes('quorum');

        this.dbLogService.save(24, 'Mutex: Lock acquisition failed', {
          lockKey,
          error: error.message,
          errorName: error?.name,
          isResourceLocked,
          isQuorumError
        }, { bookingId });

        // If another instance holds the lock, return success (duplicate webhook)
        if (isResourceLocked) {
          this.dbLogService.save(25, 'Mutex: Duplicate webhook detected - already being processed', {
            lockKey
          }, { bookingId });
          this.logger.warn(`Duplicate webhook for booking ${bookingId} - already being processed`);
          return {
            status: 'success',
            message: 'Webhook is being processed by another instance',
          };
        }

        // If Redis is unavailable (quorum error), fall back to processing without lock
        this.dbLogService.save(26, 'Mutex: Redis unavailable - processing WITHOUT lock', {
          lockKey,
          error: error.message
        }, { bookingId });
        this.logger.warn(`Redis unavailable for booking ${bookingId}, processing without lock`);
        return this.webHookService.createWebHook(data);
      }
    }

    // No bookingId - process without lock
    this.dbLogService.save(27, 'Mutex: No bookingId - processing without lock', {
      event: data?.event
    }, { bookingId: null });
    return this.webHookService.createWebHook(data);
  }
}
