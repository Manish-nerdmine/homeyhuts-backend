import { Module, forwardRef } from '@nestjs/common';
import { DatabaseModule } from '@app/common';
import { BookingAlertDocument, BookingAlertSchema } from '@app/common/models/bookingAlert.schema';
import { BookingDocument, BookingSchema } from '@app/common/models/booking.schema';
import { BookingAlertController } from './bookingAlert.controller';
import { BookingAlertService } from './bookingAlert.service';
import { BookingAlertRepository } from './bookingAlert.repository';
import { RazorpayService } from '@app/common/razorpay/razorpay.service';
import { BookingModule } from '../booking.module';

@Module({
  imports: [
    DatabaseModule.forFeature([
      { name: BookingAlertDocument.name, schema: BookingAlertSchema },
      { name: BookingDocument.name, schema: BookingSchema },
    ]),
    forwardRef(() => BookingModule),
  ],
  controllers: [BookingAlertController],
  providers: [BookingAlertService, BookingAlertRepository, RazorpayService],
  exports: [BookingAlertService, BookingAlertRepository],
})
export class BookingAlertModule {}
