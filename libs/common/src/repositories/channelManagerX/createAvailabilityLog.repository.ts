import { Types } from 'mongoose';
import { Injectable } from '@nestjs/common';
import { CreateAvailabilityModel } from '@app/common/models/channelManagerX';

@Injectable()
export class CreateAvailabilityLogRepository {
  constructor(private readonly createAvailabilityLogModel: CreateAvailabilityModel) {}

  async createAvailabilityLog(
    channexPropertyId: string,
    hhPropertyId: Types.ObjectId,
    request: object,
    response: object,
  ) {
    return await this.createAvailabilityLogModel.create({
      channexPropertyId,
      hhPropertyId,
      request,
      response,
    });
  }
}
