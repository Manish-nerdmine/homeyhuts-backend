import { Model, Types } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { Injectable, Logger } from '@nestjs/common';
import { AbstractRepository, PropertyAddressDocument } from '@app/common';
import { PropertyAddressDto } from './dto/propertyAddress.dto';
@Injectable()
export class PropertyAddressRepository extends AbstractRepository<PropertyAddressDocument> {
  protected readonly logger = new Logger(PropertyAddressRepository.name);

  constructor(
    @InjectModel(PropertyAddressDocument.name)
    PropertyAddressModel: Model<PropertyAddressDocument>,
  ) {
    super(PropertyAddressModel);
  }

  async createAddress(propertyId, propertyAddressDto: PropertyAddressDto) {
    const val = await this.model.create({
      address: propertyAddressDto?.address,
      latitude: propertyAddressDto?.latitude,
      longitude: propertyAddressDto?.longitude,
      landmark: propertyAddressDto?.landmark,
      country: propertyAddressDto?.country,
      state: propertyAddressDto?.state,
      city: propertyAddressDto?.city,
      googleCity: propertyAddressDto?.googleCity,
      pincode: propertyAddressDto?.pincode,
      IsShowLocation: propertyAddressDto?.IsShowLocation,
      propertyId: propertyId,
      googleurl: propertyAddressDto?.googleurl,
      geoLocation: [propertyAddressDto?.longitude, propertyAddressDto?.latitude],
    });

    return val;
  }

  async getAddress(propertyId) {
    const value = await this.model.findOne({ propertyId: propertyId });
    if (value) {
      return value;
    }
    return null;
  }

  async updatePropertyAddress(propertyId, propertyAddressDto: PropertyAddressDto) {
    const value = await this.model
      .findOneAndUpdate(
        { propertyId: propertyId },
        {
          $set: {
            address: propertyAddressDto?.address,
            latitude: propertyAddressDto?.latitude,
            longitude: propertyAddressDto?.longitude,
            landmark: propertyAddressDto?.landmark,
            country: propertyAddressDto?.country,
            state: propertyAddressDto?.state,
            city: propertyAddressDto?.city,
            googleCity: propertyAddressDto?.googleCity,
            pincode: propertyAddressDto?.pincode,
            IsShowLocation: propertyAddressDto?.IsShowLocation,
            propertyStatus: propertyAddressDto?.propertyStatus,
            propertyCurrentStep: propertyAddressDto?.propertyCurrentStep,
            geoLocation: [propertyAddressDto?.longitude, propertyAddressDto?.latitude],
            googleurl: propertyAddressDto?.googleurl
          },
        },
        {
          new: true,
        },
      )
      .exec();

    if (value) {
      return value;
    }
    return 'Address Not Updated';
  }

  async getPropertyStateCityList(propertyIds: Types.ObjectId[]) {
    return await this.model
      .find({ propertyId: { $in: propertyIds } })
      .select(['state', 'city'])
      .exec();
  }
}
