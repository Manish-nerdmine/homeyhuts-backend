import { Injectable } from '@nestjs/common';
import { PropertyClusterMappingModel } from '@app/common/models';
import { Types } from 'mongoose';

@Injectable()
export class PropertyClusterMappingRepository {
  constructor(private readonly propertyClusterMappingModel: PropertyClusterMappingModel) {}

  async createNextPaxClusterMapping(data: any) {
    return await this.propertyClusterMappingModel.create(data);
  }

  async updateNextPaxClusterMapping(_id: Types.ObjectId, data: any) {
    return await this.propertyClusterMappingModel.findOneAndUpdate(
      { _id },
      { $set: data },
      { new: true },
    );
  }

  async getNextPaxClusterMappingList() {
    return await this.propertyClusterMappingModel.find({ status: true, deleted: false }).exec();
  }

  async getClusterMappingList(propertyId: string) {
    return await this.propertyClusterMappingModel
      .find({ 'triggerProperty.hhPropertyId': propertyId, status: true, deleted: false })
      .exec();
  }

  async getClusterMappingById(_id: Types.ObjectId) {
    return await this.propertyClusterMappingModel
      .findById({ _id, status: true, deleted: false })
      .exec();
  }

  async getNextPaxClusterMappingById(clusterId: Types.ObjectId) {
    return await this.propertyClusterMappingModel
      .find({ clusterId, status: true, deleted: false })
      .exec();
  }
}
