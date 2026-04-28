import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { AnalyticsController } from './analytics.controller';
import { MetaCapiService } from './meta-capi.service';
import { Ga4MpService } from './ga4-mp.service';
import { CircuitBreakerService } from './circuit-breaker.service';
import { AnalyticsEventService } from './analytics-event.service';

@Module({
  imports: [ConfigModule, ThrottlerModule.forRoot([{ ttl: 60000, limit: 100 }])],
  controllers: [AnalyticsController],
  providers: [MetaCapiService, Ga4MpService, CircuitBreakerService, AnalyticsEventService],
  exports: [MetaCapiService, Ga4MpService, AnalyticsEventService],
})
export class AnalyticsModule {}
