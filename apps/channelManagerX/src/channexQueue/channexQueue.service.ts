import { ChannexQueue } from '@app/common/models/channelManagerX/channexQueue.schema';
import {
  ChannexQueueRespository,
  ChannexQueueUpdateRespository,
} from '@app/common/repositories/channelManagerX';
import { Inject, Injectable } from '@nestjs/common';
import { Types } from 'mongoose';

@Injectable()
export class ChannexQueueService {
  constructor(
    @Inject('ChannelManagerXRepositories')
    private readonly repositories: {
      channexQueueRespository: ChannexQueueRespository;
      channexQueueUpdateRespository: ChannexQueueUpdateRespository;
    },
  ) {}

  async queueAvailabilityRequest(payload: any) {
    return await this.repositories.channexQueueRespository.queueAvailabilityRequest(payload);
  }

  async getNextPendingJob(): Promise<ChannexQueue | null> {
    return await this.repositories.channexQueueRespository.getNextPendingJob();
  }

  async markJobAsDone(id: string) {
    return await this.repositories.channexQueueRespository.markJobAsDone(id);
  }

  async markJobAsFailed(id: string, errorMessage: string) {
    return await this.repositories.channexQueueRespository.markJobAsFailed(id, errorMessage);
  }

  async getAvailabilityQueue(propertyId: string) {
    return await this.repositories.channexQueueRespository.getAvailabilityQueue(propertyId);
  }

  async getRateQueue(propertyId: string) {
    return await this.repositories.channexQueueRespository.getRateQueue(propertyId);
  }

  async createQueueUpdate(payload: any) {
    return await this.repositories.channexQueueUpdateRespository.createQueueUpdate(payload);
  }

  async updateQueueStatus(ids: Types.ObjectId[]) {
    return await this.repositories.channexQueueRespository.updateQueueStatus(ids);
  }

  async createQueue(d: { propertyId: string; payload: any; type: 'availability' | 'rate' }) {
    return await this.repositories.channexQueueRespository.createQueue(d);
  }
}
