import { Model, Types } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { AbstractRepository } from '@app/common';
import { Injectable, Logger } from '@nestjs/common';
import { ChannexQueue, channexQueueDocumentType } from '@app/common/models/channelManagerX';

@Injectable()
export class ChannexQueueRespository extends AbstractRepository<channexQueueDocumentType> {
  protected readonly logger = new Logger(ChannexQueue.name);

  constructor(
    @InjectModel(ChannexQueue.name)
    channexQueueModel: Model<channexQueueDocumentType>,
  ) {
    super(channexQueueModel);
  }

  async queueAvailabilityRequest(payload: any) {
    return await this.model.create({ payload, queueStatus: 'pending' });
  }

  async getNextPendingJob(): Promise<ChannexQueue | null> {
    return await this.model.findOneAndUpdate(
      { queueStatus: 'pending' },
      { queueStatus: 'processing' },
      { sort: { createdAt: 1 }, new: true },
    );
  }

  async markJobAsDone(id: string) {
    return await this.model.findByIdAndUpdate(id, { queueStatus: 'done' });
  }

  async markJobAsFailed(id: string, errorMessage: string) {
    return await this.model.findByIdAndUpdate(id, { queueStatus: 'failed', errorMessage });
  }

  async getAvailabilityQueue(propertyId: string) {
    return await this.model
      .find({ type: 'availability', isProcessed: false, propertyId })
      .select({ _id: 1, payload: 1, propertyId: 1 })
      .lean();
  }

  async getRateQueue(propertyId: string) {
    return await this.model
      .find({ type: 'rate', isProcessed: false, propertyId })
      .select({ _id: 1, payload: 1, propertyId: 1 })
      .lean();
  }

  async updateQueueStatus(ids: Types.ObjectId[]) {
    return await this.model.updateMany({ _id: { $in: ids } }, { $set: { isProcessed: true } });
  }

  async createQueue(d: { propertyId: string; payload: any; type: 'availability' | 'rate' }) {
    return await this.model.create(d);
  }
}
