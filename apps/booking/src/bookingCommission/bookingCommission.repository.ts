import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { AbstractRepository } from '@app/common';
import { Injectable, Logger } from '@nestjs/common';
import { BookingCommissionDocument } from '@app/common/models/bookingCommission.schema';
import { CreateBookingCommissionDto } from './dto/createBookingCommission.dto';

@Injectable()
export class BookingCommissionRespository extends AbstractRepository<BookingCommissionDocument> {
  protected readonly logger = new Logger(BookingCommissionDocument.name);

  constructor(
    @InjectModel(BookingCommissionDocument.name)
    bookingCommissionModel: Model<BookingCommissionDocument>,
  ) {
    super(bookingCommissionModel);
  }

  async createBookingCommission(createBookingCommissionDto: CreateBookingCommissionDto) {
    return await this.model.create(createBookingCommissionDto);
  }
}
