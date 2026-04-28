import { Injectable, Type } from '@nestjs/common';
import { ScheduleLinkRespository } from './scheduleLink.repository';
import { Types } from 'mongoose';

@Injectable()
export class ScheduleLinkService {
  constructor(private readonly scheduleLinkRepository: ScheduleLinkRespository) {}
  async findByUserId(userId, language) {
    return this.scheduleLinkRepository.findOne({ userId, isUsed: false, language });
  }

  async create(data) {
    return this.scheduleLinkRepository.create(data);
  }

  async updateAsUsed(userId: Types.ObjectId, appoitmentId: Types.ObjectId, language: string) {
    return this.scheduleLinkRepository.findOneAndUpdate(
      { userId, isUsed: false, language },
      { isUsed: true, appoitmentId },
    );
  }
}
