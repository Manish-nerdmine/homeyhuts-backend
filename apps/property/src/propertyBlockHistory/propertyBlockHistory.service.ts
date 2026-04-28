import { Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import { PropertyBlockHistoryRepository } from './propertyBlockHistory.repository';

@Injectable()
export class PropertyBlockHistoryService {
  constructor(private readonly propertyBlockHistoryRepository: PropertyBlockHistoryRepository) {}

  async upsertBlockHistory(d: {
    id: Types.ObjectId | null;
    type?: string;
    blockDetails?: Record<string, any>;
    nextpaxBlockDetails?: Record<string, any>;
    clusterDetails?: Record<string, any>;
    bookingId?: Types.ObjectId;
    propertyId?: Types.ObjectId;
  }) {
    return await this.propertyBlockHistoryRepository.upsertBlockHistory(d);
  }

  async listBlockHistory(d: { page: number; pageSize: number }) {
    return await this.propertyBlockHistoryRepository.listBlockHistory(d);
  }

  async getBlockHistory(id: string) {
    return await this.propertyBlockHistoryRepository.getBlockHistory(id);
  }
}
