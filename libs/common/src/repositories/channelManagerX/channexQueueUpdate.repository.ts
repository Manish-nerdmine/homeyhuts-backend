import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { AbstractRepository } from '@app/common';
import { Injectable, Logger } from '@nestjs/common';
import {
  ChannexQueueUpdates,
  channexQueueUpdatesDocumentType,
} from '@app/common/models/channelManagerX/ChannexQueueUpdates.schema';

@Injectable()
export class ChannexQueueUpdateRespository extends AbstractRepository<channexQueueUpdatesDocumentType> {
  protected readonly logger = new Logger(ChannexQueueUpdates.name);

  constructor(
    @InjectModel(ChannexQueueUpdates.name)
    ChannexQueueUpdatesModel: Model<channexQueueUpdatesDocumentType>,
  ) {
    super(ChannexQueueUpdatesModel);
  }

  async createQueueUpdate(payload: any) {
    return await this.model.create(payload);
  }
}
