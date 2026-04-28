import { Module } from '@nestjs/common';
import { BookingPaymentLinkService } from './bookingPaymentLink.service';
import { DatabaseModule } from '@app/common';
import {
  BookingPaymentLinkDocument,
  BookingPaymentLinkSchema,
} from '@app/common/models/bookingPaymentLink.schema';
import { BookingPaymentLinkRespository } from './bookingPaymentLink.repository';
import { BookingPaymentLinkController } from './BookingPaymentLinkController.controller';
import { RazorpayService } from '@app/common/razorpay/razorpay.service';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      { name: BookingPaymentLinkDocument.name, schema: BookingPaymentLinkSchema },
    ]),
  ],
  controllers: [BookingPaymentLinkController],
  providers: [BookingPaymentLinkService, BookingPaymentLinkRespository, RazorpayService],
  exports: [BookingPaymentLinkService, BookingPaymentLinkRespository],
})
export class BookingPaymentLinkModule {}
