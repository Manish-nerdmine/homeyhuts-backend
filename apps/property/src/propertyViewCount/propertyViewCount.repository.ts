import { Model, Types } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { Injectable, Logger } from '@nestjs/common';
import { AbstractRepository, PropertyViewCountDocument } from '@app/common';
import { CreatePropertyViewCountDto } from './dto/createPropertyViewCount.dto';

@Injectable()
export class PropertyViewCountRepository extends AbstractRepository<PropertyViewCountDocument> {
  protected readonly logger = new Logger(PropertyViewCountRepository.name);

  constructor(
    @InjectModel(PropertyViewCountDocument.name)
    PropertyViewCountModel: Model<PropertyViewCountDocument>,
  ) {
    super(PropertyViewCountModel);
  }

  async createPropertyInfoViewCount(createPropertyViewCountDto: CreatePropertyViewCountDto) {
    const infoViewCount = 1;
    const propertyViewCount = await this.model.create({
      infoViewCount: infoViewCount,
      propertyId: createPropertyViewCountDto?.propertyId,
    });
    return propertyViewCount;
  }

  async updatePropertyInfoViewCount(infoViewCount: number, _id: Types.ObjectId) {
    const propertyViewCount = await this.model
      .findByIdAndUpdate(_id, { $set: { infoViewCount: infoViewCount } }, { new: true })
      .exec();
    return propertyViewCount;
  }
}
