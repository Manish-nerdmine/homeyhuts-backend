import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ChannexBookingLogs } from '@app/common/models/channelManagerX/channelBookingLogs.schema';

@Injectable()
export class ChannexBookingLogsRepository {
  constructor(
    @InjectModel(ChannexBookingLogs.name)
    private readonly channexBookingLogsModel: Model<ChannexBookingLogs>,
  ) {}

  async createBookingLogs(
    channexPropertyId: string,
    hhPropertyId?: Types.ObjectId,
    request?: object,
    response?: object,
  ) {
    return await this.channexBookingLogsModel.create({
      channexPropertyId: channexPropertyId,
      hhPropertyId: hhPropertyId,
      request: request,
      response: response,
    });
  }
}
