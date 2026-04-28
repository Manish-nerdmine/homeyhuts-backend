import { Injectable } from '@nestjs/common';

import { CreateBookingCommissionDto } from './dto/createBookingCommission.dto';
import { BookingCommissionRespository } from './bookingCommission.repository';

@Injectable()
export class BookingCommissionService {
  constructor(private readonly bookingCommissionRespository: BookingCommissionRespository) {}

  async createBookingCommission(createBookingCommissionDto: CreateBookingCommissionDto) {
    return await this.bookingCommissionRespository.createBookingCommission(
      createBookingCommissionDto,
    );
  }
}
