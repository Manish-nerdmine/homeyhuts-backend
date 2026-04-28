import { Types } from 'mongoose';
import { Injectable } from '@nestjs/common';
import { PropertyClusterModel } from '@app/common/models';

@Injectable()
export class PropertyClusterRepository {
  constructor(private readonly propertyClusterModel: PropertyClusterModel) {}

  async createNextPaxPropertyCluster(data: any) {
    return await this.propertyClusterModel.create(data);
  }

  async updateNextPaxPropertyCluster(_id: Types.ObjectId, data: any) {
    return await this.propertyClusterModel.findOneAndUpdate({ _id }, { $set: data }, { new: true });
  }

  async getNextPaxPropertyClusterList() {
    return await this.propertyClusterModel.find({ status: true, deleted: false }).exec();
  }

  async getClusterListByHHPropertyId(hhPropertyId: string) {
    return await this.propertyClusterModel
      .find({
        status: true,
        deleted: false,
        'propertyIds.hhPropertyId': hhPropertyId,
      })
      .exec();
  }

  async getNextPaxClusterById(_id: Types.ObjectId) {
    return await this.propertyClusterModel.findById({ _id, status: true, deleted: false }).exec();
  }

  async getNextPaxCluster(data: any) {
    return await this.propertyClusterModel.findOne(data).exec();
  }
}
