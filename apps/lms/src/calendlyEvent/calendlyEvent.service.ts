import { Injectable } from '@nestjs/common';
import { CalendlyEventRespository } from './calendlyEvent.repository';
import { Types } from 'mongoose';
import { ICalendyWebhook } from '@app/common';

@Injectable()
export class CalendlyEventService {
  constructor(private readonly scheduleLinkRepository: CalendlyEventRespository) {}
  async create(data: { appointmentId: Types.ObjectId; data: ICalendyWebhook }) {
    return this.scheduleLinkRepository.create(data);
  }
}
