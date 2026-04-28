import { Model, Types } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { Injectable, Logger } from '@nestjs/common';
import { AbstractRepository, PropertyOwnerUserDocument } from '@app/common';

import { CreatePropertyOwnerDto } from './dto/createPropertyOwnerUser.dto';

@Injectable()
export class PropertyOwnerUserRepository extends AbstractRepository<PropertyOwnerUserDocument> {
  protected readonly logger = new Logger(PropertyOwnerUserRepository.name);
  constructor(
    @InjectModel(PropertyOwnerUserDocument.name)
    PropertyOwnerUserModel: Model<PropertyOwnerUserDocument>,
  ) {
    super(PropertyOwnerUserModel);
  }

  async createPropertyOwner(createPropertyOwnerDto: CreatePropertyOwnerDto) {
    return await this.model.create(createPropertyOwnerDto);
  }

  async updatePropertyOwner(_id: Types.ObjectId, data: Partial<PropertyOwnerUserDocument>) {
    return await this.model.updateOne({ _id: _id }, { $set: data }, { lean: true });
  }

  async getPropertyOwnerList() {
    return await this.model
      .find({ status: true })
      .select('user')
      .populate('user', {
        _id: 1,
        firstName: 1,
        middleName: 1,
        lastName: 1,
        status: 1,
        accountId: 1,
      })
      .exec();
  }
}
