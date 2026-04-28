import { Types } from 'mongoose';
import { Injectable } from '@nestjs/common';
import { ChannelPropertySyncModel } from '@app/common/models/channelManagerX';
import { PaginationDto } from 'apps/channelManagerX/src/dto/pagination.dto';
import { PropertyListDto } from 'apps/channelManagerX/src/dto/propertyList.dto';
import { ObjectId } from 'mongodb';

@Injectable()
export class ChannelPropertySyncRepository {
  constructor(private readonly channelPropertySyncModel: ChannelPropertySyncModel) {}

  async createChannelProperty(
    channexPropertyId: string,
    roomTypeId: string,
    hhPropertyId: Types.ObjectId,
    hhpropertySerialId: number,
  ) {
    return await this.channelPropertySyncModel.create({
      channexPropertyId,
      roomTypeId,
      hhPropertyId,
      hhpropertySerialId,
    });
  }

  async getChannelPropertySync(hhPropertyId: Types.ObjectId) {
    return await this.channelPropertySyncModel.findOne({
      hhPropertyId,
      status: true,
      deleted: false,
    });
  }

  async getChannelPropertySyncByChannexId(channexPropertyId: string) {
    return await this.channelPropertySyncModel
      .find({
        channexPropertyId,
        status: true,
        deleted: false,
      })
      .lean();
  }

  async getAllConnectedPropertySync(propertyListDto: PropertyListDto) {
    const skip = (+propertyListDto?.page - 1) * +propertyListDto?.pageSize;
    const searchQuery: any = {
      status: true,
      deleted: false,
    };

    if (propertyListDto?.search) {
      const searchValue = propertyListDto?.search;
      if (ObjectId.isValid(searchValue)) {
        searchQuery.hhPropertyId = new ObjectId(searchValue);
      } else if (!isNaN(Number(searchValue))) {
        searchQuery.hhpropertySerialId = Number(searchValue);
      }
    }

    const [data, totalCount] = await Promise.all([
      this.channelPropertySyncModel.find(searchQuery).skip(skip).limit(+propertyListDto?.pageSize),
      this.channelPropertySyncModel.countDocuments(searchQuery),
    ]);

    return { data, totalCount };
  }

  async getConnectedPropertiesByHHPropertyIds(hhPropertyIds: string[]) {
    const searchQuery: any = {
      status: true,
      deleted: false,
      hhPropertyId: { $in: hhPropertyIds.map((id) => new Types.ObjectId(id)) }, // Important part
    };

    const [data, totalCount] = await Promise.all([
      this.channelPropertySyncModel.find(searchQuery),
      this.channelPropertySyncModel.countDocuments(searchQuery),
    ]);

    return { data, totalCount };
  }

  async getChannexProperty(channexPropertyId: string, roomTypeId: string) {
    return await this.channelPropertySyncModel.findOne({
      channexPropertyId,
      roomTypeId,
      status: true,
      deleted: false,
    });
  }

  async getChannelProperty(channexPropertyId: string) {
    return await this.channelPropertySyncModel.findOne({
      channexPropertyId,
      status: true,
      deleted: false,
    });
  }

  // Mark Deactivate Channel Manager 
  async updateChannexProperty(hhPropertyId){
    await this.channelPropertySyncModel.findOneAndUpdate({hhPropertyId: hhPropertyId}, {$set: {status: false, deleted: true}})
  }

  async getAllConnectedHHPropertyIds() {
    const properties = await this.channelPropertySyncModel
      .find({
        status: true,
        deleted: false,
      })
      .select('hhPropertyId')
      .lean();
    return properties.map((p) => p.hhPropertyId);
  }
}
