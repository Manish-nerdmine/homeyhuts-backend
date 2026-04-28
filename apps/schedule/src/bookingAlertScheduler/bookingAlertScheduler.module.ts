import { Module } from '@nestjs/common';
import { BookingAlertSchedulerService } from './bookingAlertScheduler.service';

@Module({
  providers: [BookingAlertSchedulerService],
  exports: [BookingAlertSchedulerService],
})
export class BookingAlertSchedulerModule {}
