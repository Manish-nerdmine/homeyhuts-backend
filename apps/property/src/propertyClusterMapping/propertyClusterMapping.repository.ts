import { AbstractRepository } from '@app/common';
import { PropertyClusterMapping } from '@app/common/models';
import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

@Injectable()
export class PropertyClusterMappingRepository extends AbstractRepository<PropertyClusterMapping> {
  // constructor(private readonly model: PropertyClusterMappingModel) {}

  protected readonly logger = new Logger(PropertyClusterMappingRepository.name);

  constructor(
    @InjectModel(PropertyClusterMapping.name)
    PropertyClusterMappingModel: Model<PropertyClusterMapping>,
  ) {
    super(PropertyClusterMappingModel);
  }

  async createNextPaxClusterMapping(data: any) {
    return await this.model.create(data);
  }

  async updateNextPaxClusterMapping(_id: Types.ObjectId, data: any) {
    return await this.model.findOneAndUpdate({ _id }, { $set: data }, { new: true });
  }

  async getNextPaxClusterMappingList() {
    return await this.model.find({ status: true, deleted: false }).exec();
  }

  async getClusterMappingList(propertyId: string) {
    return await this.model
      .find({ 'triggerProperty.hhPropertyId': propertyId, status: true, deleted: false })
      .exec();
  }

  async getClusterMappingById(_id: Types.ObjectId) {
    return await this.model.findById({ _id, status: true, deleted: false }).exec();
  }

  async getNextPaxClusterMappingById(clusterId: Types.ObjectId) {
    return await this.model.find({ clusterId, status: true, deleted: false }).lean().exec();
  }

  async deleteClusterMapping(clusterId: Types.ObjectId) {
    return await this.model
      .updateMany({ clusterId }, { $set: { status: false, deleted: true } })
      .exec();
  }

  // get affectedProperties which has been triggered by property (using index triggerProperty.hhPropertyId )
  async getPropertiesByTriggerProperty(hhPropertyId: string) {
    return await this.model.find({ 'triggerProperty.hhPropertyId': hhPropertyId }).lean().exec();
  }
}
