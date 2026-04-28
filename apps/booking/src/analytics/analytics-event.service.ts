import { Injectable, Logger } from '@nestjs/common';
import { MetaCapiService } from './meta-capi.service';
import { Ga4MpService } from './ga4-mp.service';
import { AnalyticsEventDto } from './dto/analytics-event.dto';

const META_ONLY_RELAY_EVENTS = new Set(['InitiateCheckout', 'AddPaymentInfo']);

/**
 * Lightweight facade for firing analytics events.
 *
 * Used by both:
 * 1. AnalyticsController — frontend relay endpoint
 * 2. WebHookService — server-side booking & subscription events
 *
 * All calls are fire-and-forget. Failures are logged but never thrown.
 */
@Injectable()
export class AnalyticsEventService {
  private readonly logger = new Logger(AnalyticsEventService.name);

  constructor(
    private readonly metaCapiService: MetaCapiService,
    private readonly ga4MpService: Ga4MpService,
  ) {}

  /**
   * Fan out an analytics event to Meta CAPI + GA4 MP.
   *
   * This is fire-and-forget — it catches all errors internally.
   * Call this without `await` when you don't want to block the caller.
   *
   * @param dto      - Analytics event payload
   * @param clientIp - Optional client IP (available from HTTP relay, not from webhooks)
   */
  fireAndForget(dto: AnalyticsEventDto, clientIp?: string): void {
    this.processAsync(dto, clientIp).catch((err) => {
      this.logger.error(
        `Analytics fire-and-forget failed for ${dto.event_name}: ${err.message}`,
      );
    });
  }

  /**
   * Send an analytics event with await (for cases where you need to wait).
   */
  async send(dto: AnalyticsEventDto, clientIp?: string): Promise<void> {
    await this.processAsync(dto, clientIp);
  }

  private async processAsync(
    dto: AnalyticsEventDto,
    clientIp?: string,
  ): Promise<void> {
    const relayOperations = [
      {
        service: 'Meta CAPI',
        promise: this.metaCapiService.sendEvent(dto, clientIp),
      },
    ];

    if (!META_ONLY_RELAY_EVENTS.has(dto.event_name)) {
      relayOperations.push({
        service: 'GA4 MP',
        promise: this.ga4MpService.sendEvent(dto),
      });
    }

    const results = await Promise.allSettled(
      relayOperations.map(({ promise }) => promise),
    );

    results.forEach((result, index) => {
      const { service } = relayOperations[index];
      if (result.status === 'rejected') {
        this.logger.error(
          `${service} failed for "${dto.event_name}" ` +
            `(event_id: ${dto.event_id}): ${result.reason?.message}`,
        );
      }
    });
  }
}
