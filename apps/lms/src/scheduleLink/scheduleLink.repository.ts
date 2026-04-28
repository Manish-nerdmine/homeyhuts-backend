import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { AbstractRepository, ScheduleLinkDocument } from '@app/common';
import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class ScheduleLinkRespository extends AbstractRepository<ScheduleLinkDocument> {
  protected readonly logger = new Logger(ScheduleLinkDocument.name);

  constructor(
    @InjectModel(ScheduleLinkDocument.name) appointmentModel: Model<ScheduleLinkDocument>,
  ) {
    super(appointmentModel);
  }
}
