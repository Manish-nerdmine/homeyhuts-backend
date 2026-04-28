import { Module, forwardRef } from '@nestjs/common';
import { CommonModule } from '@app/common';
import { WebHookService } from './webHook.service';
import { WebHookController } from './webHook.controller';

import { BookingModule } from '../booking.module';
import { BookingService } from '../booking.service';
import { BookingPaymentTimelineService } from '../bookingPaymentTimeline/paymentTimeline.service';
import { BookingPaymentTimelineModule } from '../bookingPaymentTimeline/paymentTimeline.module';
import { PromocodeService } from '../promocode/promocode.service';
import { PromocodeModule } from '../promocode/promocode.module';
import { RazorpayService } from '@app/common/razorpay/razorpay.service';
import { BookingPaymentLinkService } from '../bookingPaymentLink/bookingPaymentLink.service';
import { BookingPaymentLinkModule } from '../bookingPaymentLink/bookingPaymentLink.module';
import { BookingActivityLogModule } from '../bookingActivityLog/bookingActivityLog.module';
import { DbLogModule } from '../dbLog/dbLog.module';
import { AnalyticsModule } from '../analytics/analytics.module';

@Module({
  imports: [
    CommonModule,
    BookingPaymentTimelineModule,
    BookingPaymentLinkModule,
    PromocodeModule,
    BookingActivityLogModule,
    DbLogModule,
    AnalyticsModule,
    forwardRef(() => BookingModule),
  ],
  controllers: [WebHookController],
  providers: [
    WebHookService,
    RazorpayService,
    BookingPaymentTimelineService,
    BookingService,
    PromocodeService,
    BookingPaymentLinkService,
  ],
})
export class WebHookModule { }
