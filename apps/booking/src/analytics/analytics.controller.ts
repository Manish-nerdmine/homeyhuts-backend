import {
  Controller,
  Post,
  Body,
  Req,
  HttpCode,
  Logger,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { EventPattern, Payload } from '@nestjs/microservices';
import { Request } from 'express';
import { Throttle } from '@nestjs/throttler';
import { AnalyticsEventService } from './analytics-event.service';
import { AnalyticsEventDto } from './dto/analytics-event.dto';

@Controller('analytics')
export class AnalyticsController {
  private readonly logger = new Logger(AnalyticsController.name);

  constructor(private readonly analyticsEventService: AnalyticsEventService) {}

  /**
   * Unified analytics relay endpoint (HTTP).
   *
   * Frontend sends ONE request → backend fans out to Meta CAPI + GA4 MP.
   * Returns 202 immediately. External API calls happen asynchronously.
   *
   * CRITICAL: The event_id field MUST be preserved as-is — it matches
   * the eventID passed to the client-side fbq() call for deduplication.
   */
  @Post('event')
  @HttpCode(202)
  @Throttle({ default: { limit: 100, ttl: 60000 } })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
  handleEvent(@Body() dto: AnalyticsEventDto, @Req() req: Request): { status: string } {
    // Enrich with server-side data
    if (!dto.user_data) dto.user_data = {};
    dto.user_data.client_user_agent =
      dto.user_data.client_user_agent || (req.headers['user-agent'] as string);

    const clientIp = this.extractClientIp(req);

    this.logger.debug(`Received: ${dto.event_name} (id: ${dto.event_id})`);

    // Fire-and-forget — return 202 immediately
    this.analyticsEventService.fireAndForget(dto, clientIp);

    return { status: 'accepted' };
  }

  /**
   * TCP handler for cross-service analytics events.
   *
   * Other microservices (e.g. hostItYourself) emit 'analytics.track'
   * via their booking TCP client. This handler receives those events
   * and forwards them to Meta CAPI + GA4 MP.
   *
   * No IP/UA available here since these are server-to-server calls.
   */
  @EventPattern('analytics.track')
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
  handleTcpEvent(@Payload() dto: AnalyticsEventDto): void {
    this.logger.debug(`TCP analytics.track: ${dto.event_name} (id: ${dto.event_id})`);
    this.analyticsEventService.fireAndForget(dto);
  }

  /**
   * Extract real client IP, respecting reverse proxy headers.
   */
  private extractClientIp(req: Request): string {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string') return forwarded.split(',')[0].trim();
    if (Array.isArray(forwarded)) return forwarded[0];

    const realIp = req.headers['x-real-ip'];
    if (typeof realIp === 'string') return realIp;

    return req.ip || req.socket?.remoteAddress || '';
  }
}
