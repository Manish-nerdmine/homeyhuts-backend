import { Types } from 'mongoose';
import { Injectable } from '@nestjs/common';
import { CreateRatePlanLogModel } from '@app/common/models/channelManagerX';

@Injectable()
export class CreateRatePlanLogRepository {
  constructor(private readonly createRatePlanLogModel: CreateRatePlanLogModel) {}

  async createRatePlanLog(
    channexPropertyId: string,
    request: object,
    response: object,
    hhPropertyId?: Types.ObjectId,
  ) {
    return await this.createRatePlanLogModel.create({
      channexPropertyId,
      request,
      response,
      hhPropertyId,
    });
  }
}
