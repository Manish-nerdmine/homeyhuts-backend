import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model , Types } from 'mongoose';
import {
  ChannelFullSyncLogs,
  ChannelFullSyncLogsDocument,
  ChannelFullSyncLogsModel,
} from '../../models/channelManagerX/channelFullSyncLogs.schema';

@Injectable()
export class ChannelFullSyncLogsRepository {
  constructor(
    @InjectModel(ChannelFullSyncLogs.name)
    private readonly channelFullSyncLogsModel: Model<ChannelFullSyncLogsDocument>,
  ) {}

  async create(data: Partial<ChannelFullSyncLogs>): Promise<ChannelFullSyncLogsDocument> {
    return this.channelFullSyncLogsModel.create(data);
  }

  async findById(id: string): Promise<ChannelFullSyncLogsDocument> {
    return this.channelFullSyncLogsModel.findById(id).exec();
  }

  async findByPropertyId(propertyId: string): Promise<ChannelFullSyncLogsDocument[]> {
    return this.channelFullSyncLogsModel
      .find({ hhPropertyId: propertyId, deleted: false })
      .sort({ createdAt: -1 })
      .exec();
  }

  async getLatestSync(propertyId: string): Promise<ChannelFullSyncLogsDocument> {
    return this.channelFullSyncLogsModel
      .findOne({ hhPropertyId: propertyId, deleted: false })
      .sort({ createdAt: -1 })
      .exec();
  }

  async findByChannelId(channelId: string): Promise<ChannelFullSyncLogsDocument[]> {
    return this.channelFullSyncLogsModel
      .find({ channelId, deleted: false })
      .sort({ createdAt: -1 })
      .exec();
  }

  async findBySyncType(syncType: string): Promise<ChannelFullSyncLogsDocument[]> {
    return this.channelFullSyncLogsModel
      .find({ syncType, deleted: false })
      .sort({ createdAt: -1 })
      .exec();
  }

  async updateById(id: string, data: Partial<ChannelFullSyncLogs>): Promise<ChannelFullSyncLogsDocument> {
    return this.channelFullSyncLogsModel
      .findByIdAndUpdate(id, data, { new: true })
      .exec();
  }

  async updateLastSyncedAt(propertyId: string, channelId: string): Promise<ChannelFullSyncLogsDocument> {
    return this.channelFullSyncLogsModel
      .findOneAndUpdate(
        { hhPropertyId: propertyId, channelId, deleted: false },
        { lastSyncedAt: new Date() },
        { new: true }
      )
      .exec();
  }

  async deleteById(id: string): Promise<ChannelFullSyncLogsDocument> {
    return this.channelFullSyncLogsModel
      .findByIdAndUpdate(id, { deleted: true, deletedAt: new Date() }, { new: true })
      .exec();
  }

  async findAll(limit: number = 10, skip: number = 0): Promise<ChannelFullSyncLogsDocument[]> {
    return this.channelFullSyncLogsModel
      .find({ deleted: false })
      .sort({ createdAt: -1 })
      .limit(limit)
      .skip(skip)
      .exec();
  }

  async countByPropertyId(propertyId: string): Promise<number> {
    return this.channelFullSyncLogsModel
      .countDocuments({ hhPropertyId: propertyId, deleted: false })
      .exec();
  }

  async getActiveSyncs(): Promise<ChannelFullSyncLogsDocument[]> {
    return this.channelFullSyncLogsModel
      .find({ status: true, deleted: false })
      .sort({ createdAt: -1 })
      .exec();
  }

  async findByDateRange(
    startDate: Date,
    endDate: Date,
    propertyId?: string
  ): Promise<ChannelFullSyncLogsDocument[]> {
    const query: any = {
      createdAt: { $gte: startDate, $lte: endDate },
      deleted: false
    };

    if (propertyId) {
      query.hhPropertyId = propertyId;
    }

    return this.channelFullSyncLogsModel
      .find(query)
      .sort({ createdAt: -1 })
      .exec();
  }

  async getSyncStats(propertyId?: string): Promise<{
    total: number;
    successful: number;
    failed: number;
    lastSync: Date | null;
  }> {
    const query: any = { deleted: false };
    if (propertyId) {
      query.hhPropertyId = propertyId;
    }

    const [total, successful, failed, lastSync] = await Promise.all([
      this.channelFullSyncLogsModel.countDocuments(query),
      this.channelFullSyncLogsModel.countDocuments({ ...query, status: 'COMPLETED' }),
      this.channelFullSyncLogsModel.countDocuments({ ...query, status: 'FAILED' }),
      this.channelFullSyncLogsModel
        .findOne(query)
        .sort({ createdAt: -1 })
        .select('createdAt')
        .exec()
    ]);

    return {
      total,
      successful,
      failed,
      lastSync: lastSync?.createdAt || null
    };
  }

  //get by channelId and channelName lastest sync
  async getLatestSyncByChannelIdAndChannelName(channelId: string, channelName: string): Promise<ChannelFullSyncLogsDocument> {
    return await this.channelFullSyncLogsModel
      .findOne({ channelId, channelName, deleted: false })
      .sort({ createdAt: -1 }).limit(1)
      .exec();
  }

  //get latest by hhPropertyId and channelName
  async getSyncByChannelIdAndHomeyhutsPropertyId(hhPropertyId: string, channelName: string): Promise<ChannelFullSyncLogsDocument> {
    return await this.channelFullSyncLogsModel
      .findOne({ hhPropertyId, channelName, deleted: false })
      .sort({ createdAt: -1 })
      .exec();
  }

}
