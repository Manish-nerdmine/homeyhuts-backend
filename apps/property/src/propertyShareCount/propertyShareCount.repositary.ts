import { Model, Types } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { Injectable, Logger } from '@nestjs/common';
import { AbstractRepository, PropertyShareViewCountDocument } from '@app/common';

@Injectable()
export class PropertyShareViewCountRepository extends AbstractRepository<PropertyShareViewCountDocument> {
  protected readonly logger = new Logger(PropertyShareViewCountRepository.name);

  constructor(
    @InjectModel(PropertyShareViewCountDocument.name)
    propertyLikeDocument: Model<PropertyShareViewCountDocument>,
  ) {
    super(propertyLikeDocument);
  }

  async createShareViewCount( propertyId: Types.ObjectId, userId?: Types.ObjectId, meta_data?: object) {
    return await this.model.create({propertyId: propertyId, userId: userId, meta_data: meta_data});
  }

  async getShareViewCount(propertyId: Types.ObjectId, meta_data?: object) {
    return await this.model.findOne({ propertyId: propertyId, meta_data: meta_data });
  }

 async updateViewCount(_id: Types.ObjectId) {
    return await this.model.findOneAndUpdate(
        { _id: _id }, // Increment the viewCount by 1
        { new: true }  // Return the updated document
      );
 }
}
