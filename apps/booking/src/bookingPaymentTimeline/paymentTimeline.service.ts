import { Injectable } from '@nestjs/common';

import { CreateBookingPaymentTimelineDto } from './dto/createBookingPaymentTimeline.dto';
import { BookingPaymentTimelineRespository } from './paymentTimeline.repository';

@Injectable()
export class BookingPaymentTimelineService {
  constructor(
    private readonly bookingPaymentTimelineRespository: BookingPaymentTimelineRespository,
  ) {}
  async createBookingPaymentTimeline(
    createBookingPaymentTimelineDto: CreateBookingPaymentTimelineDto,
  ) {
    return await this.bookingPaymentTimelineRespository.createBookingPaymentTimeline(
      createBookingPaymentTimelineDto,
    );
  }
}
