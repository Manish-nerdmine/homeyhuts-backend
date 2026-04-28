import { Types } from 'mongoose';
import { Injectable } from '@nestjs/common';
import { CreatePropertyLogModel } from '@app/common/models/channelManagerX';

@Injectable()
export class CreatePropertyLogRepository {
  constructor(private readonly createPropertyLogModel: CreatePropertyLogModel) {}

  async createPropertyLog(
    channexPropertyId: string,
    hhPropertyId: Types.ObjectId,
    request: object,
    response: object,
  ) {
    return await this.createPropertyLogModel.create({
      channexPropertyId,
      hhPropertyId,
      request,
      response,
    });
  }
}
