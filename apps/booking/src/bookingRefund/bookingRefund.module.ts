import { Module } from '@nestjs/common';
import { DatabaseModule } from '@app/common';
import {
  BookingRefundDocument,
  BookingRefundSchema,
} from '@app/common/models/bookingRefund.schema';

import { BookingRefundService } from './bookingRefund.service';
import { BookingRefundRespository } from './bookingRefund.repository';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([{ name: BookingRefundDocument.name, schema: BookingRefundSchema }]),
  ],
  providers: [BookingRefundService, BookingRefundRespository],
  exports: [BookingRefundService, BookingRefundRespository],
})
export class BookingRefundModule {}
