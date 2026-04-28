import { Injectable } from '@nestjs/common';
import { RescheduleRespository } from './reschedule.repository';
import { Types } from 'mongoose';

@Injectable()
export class RescheduleService {
  constructor(private readonly rescheduleLinkRepository: RescheduleRespository) {}
  async createNew({
    appointmentId,
    from,
    reason,
  }: {
    appointmentId: Types.ObjectId;
    from: {
      start_time: Date;
      end_time: Date;
    };
    reason?: string;
  }) {
    await this.rescheduleLinkRepository.findAndUpdateStatus(appointmentId);

    return this.rescheduleLinkRepository.create({ appointmentId, from, reason, isLatest: true });
  }

  async updateToTime({
    appointmentId,
    to,
  }: {
    appointmentId: Types.ObjectId;
    to: {
      start_time: Date;
      end_time: Date;
    };
  }) {
    return this.rescheduleLinkRepository.findOneAndUpdate(
      { appointmentId, isLatest: true },
      { to },
    );
  }
}
