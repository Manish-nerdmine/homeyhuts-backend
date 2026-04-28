import { Model, Types } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { Injectable, Logger } from '@nestjs/common';
import { AbstractRepository, PropertyLikeDocument } from '@app/common';

@Injectable()
export class PropertyLikeRepository extends AbstractRepository<PropertyLikeDocument> {
  protected readonly logger = new Logger(PropertyLikeRepository.name);

  constructor(
    @InjectModel(PropertyLikeDocument.name)
    propertyLikeDocument: Model<PropertyLikeDocument>,
  ) {
    super(propertyLikeDocument);
  }

  async addLikeProperty(userId: Types.ObjectId, status: boolean, propertyId: Types.ObjectId) {
    return await this.model.create({ user: userId, status, propertyId: propertyId });
  }

 
}
