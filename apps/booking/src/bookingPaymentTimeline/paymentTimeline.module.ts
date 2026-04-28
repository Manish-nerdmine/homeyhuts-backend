import { Module } from '@nestjs/common';

import { BookingPaymentTimelineService } from './paymentTimeline.service';
import { BookingPaymentTimelineRespository } from './paymentTimeline.repository';
import {
  BookingPaymentTimelineDocument,
  BookingPaymentTimelineSchema,
} from '@app/common/models/bookingPaymentTimeline.schema';
import { DatabaseModule } from '@app/common';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      { name: BookingPaymentTimelineDocument.name, schema: BookingPaymentTimelineSchema },
    ]),
  ],
  providers: [BookingPaymentTimelineService, BookingPaymentTimelineRespository],
  exports: [BookingPaymentTimelineService, BookingPaymentTimelineRespository],
})
export class BookingPaymentTimelineModule {}
