import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { AbstractRepository } from '@app/common';
import { Injectable, Logger } from '@nestjs/common';
import { BookingPaymentTimelineDocument } from '@app/common/models/bookingPaymentTimeline.schema';

import { CreateBookingPaymentTimelineDto } from './dto/createBookingPaymentTimeline.dto';

@Injectable()
export class BookingPaymentTimelineRespository extends AbstractRepository<BookingPaymentTimelineDocument> {
  protected readonly logger = new Logger(BookingPaymentTimelineDocument.name);

  constructor(
    @InjectModel(BookingPaymentTimelineDocument.name)
    bookingPaymentTimelineModel: Model<BookingPaymentTimelineDocument>,
  ) {
    super(bookingPaymentTimelineModel);
  }

  async createBookingPaymentTimeline(
    createBookingPaymentTimelineDto: CreateBookingPaymentTimelineDto,
  ) {
    return await this.model.create(createBookingPaymentTimelineDto);
  }
}
