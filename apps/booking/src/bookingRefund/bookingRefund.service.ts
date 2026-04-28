import { Injectable } from '@nestjs/common';

import { BookingRefundRespository } from './bookingRefund.repository';
import { CreateBookingRefundDto } from './dto/createBookingRefund.dto';

@Injectable()
export class BookingRefundService {
  constructor(private readonly bookingRefundRespository: BookingRefundRespository) {}
  async createBookingRefund(createBookingRefundDto: CreateBookingRefundDto) {
    return await this.bookingRefundRespository.createBookingRefund(createBookingRefundDto);
  }
}
