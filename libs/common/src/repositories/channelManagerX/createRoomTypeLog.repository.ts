import { Types } from 'mongoose';
import { Injectable } from '@nestjs/common';
import { CreateRoomTypeLogModel } from '@app/common/models/channelManagerX';

@Injectable()
export class CreateRoomTypeLogRepository {
  constructor(private readonly createRoomTypeLogModel: CreateRoomTypeLogModel) {}

  async createRoomTypeLog(
    channexPropertyId: string,
    hhPropertyId: Types.ObjectId,
    request: object,
    response: object,
  ) {
    return await this.createRoomTypeLogModel.create({
      channexPropertyId,
      hhPropertyId,
      request,
      response,
    });
  }
}
