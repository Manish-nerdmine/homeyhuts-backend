import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { AbstractRepository, AppointmentDocument } from '@app/common';
import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class AppointmentRespository extends AbstractRepository<AppointmentDocument> {
  protected readonly logger = new Logger(AppointmentDocument.name);

  constructor(@InjectModel(AppointmentDocument.name) appointmentModel: Model<AppointmentDocument>) {
    super(appointmentModel);
  }
}
