import { Model, Types } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { AbstractRepository, RescheduleDocument } from '@app/common';
import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class RescheduleRespository extends AbstractRepository<RescheduleDocument> {
  protected readonly logger = new Logger(RescheduleDocument.name);

  constructor(@InjectModel(RescheduleDocument.name) appointmentModel: Model<RescheduleDocument>) {
    super(appointmentModel);
  }

  async findAndUpdateStatus(appointmentId: Types.ObjectId) {
    return this.model
      .findOneAndUpdate({ appointmentId, isLatest: true }, { isLatest: false })
      .lean();
  }
}
