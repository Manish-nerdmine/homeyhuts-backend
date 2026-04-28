import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { AbstractRepository, CalendlyEventDocument } from '@app/common';
import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class CalendlyEventRespository extends AbstractRepository<CalendlyEventDocument> {
  protected readonly logger = new Logger(CalendlyEventDocument.name);

  constructor(
    @InjectModel(CalendlyEventDocument.name) appointmentModel: Model<CalendlyEventDocument>,
  ) {
    super(appointmentModel);
  }
}
