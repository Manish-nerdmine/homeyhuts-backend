import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { Injectable, Logger } from '@nestjs/common';
import { AbstractRepository, AccommodationTypeDocument } from '@app/common';
import { Types } from 'mongoose';

@Injectable()
export class PropertyAccommodationTypeRepository extends AbstractRepository<AccommodationTypeDocument> {
  protected readonly logger = new Logger(PropertyAccommodationTypeRepository.name);

  constructor(
    @InjectModel(AccommodationTypeDocument.name)
    PropertyAccommodationTypeModel: Model<AccommodationTypeDocument>,
  ) {
    super(PropertyAccommodationTypeModel);
  }

  async getPropertyAccommodationTypeList() {
    const getPropertyAccommodation = await this.model.find().exec();
    return getPropertyAccommodation;
  }

  async getPropertyAccommodationTypeListId() {
    const getPropertyAccommodationId = await this.model.find().select('name').exec();
    return getPropertyAccommodationId;
  }


  async getPropertyAccommodationTypeListById(id: Types.ObjectId) {
    const getPropertyAccommodationId = await this.model.findOne({ _id: id }).exec();
    return getPropertyAccommodationId;

  }

  
}
