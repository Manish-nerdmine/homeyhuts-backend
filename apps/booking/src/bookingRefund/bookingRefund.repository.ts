import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { AbstractRepository } from '@app/common';
import { Injectable, Logger } from '@nestjs/common';

import { BookingRefundDocument } from '@app/common/models/bookingRefund.schema';
import { CreateBookingRefundDto } from './dto/createBookingRefund.dto';

@Injectable()
export class BookingRefundRespository extends AbstractRepository<BookingRefundDocument> {
  protected readonly logger = new Logger(BookingRefundDocument.name);

  constructor(
    @InjectModel(BookingRefundDocument.name)
    bookingRefundModel: Model<BookingRefundDocument>,
  ) {
    super(bookingRefundModel);
  }

  async createBookingRefund(createBookingRefundDto: CreateBookingRefundDto) {
    return await this.model.create(createBookingRefundDto);
  }
}
