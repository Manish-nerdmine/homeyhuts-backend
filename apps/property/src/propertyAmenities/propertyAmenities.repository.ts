import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { Injectable, Logger } from '@nestjs/common';
import { AbstractRepository, PropertyAmenitiesAndTypeDocument } from '@app/common';

@Injectable()
export class PropertyAmenitiesRepository extends AbstractRepository<PropertyAmenitiesAndTypeDocument> {
  protected readonly logger = new Logger(PropertyAmenitiesRepository.name);

  constructor(
    @InjectModel(PropertyAmenitiesAndTypeDocument.name)
    PropertyAmenitiesAndTypeModel: Model<PropertyAmenitiesAndTypeDocument>,
  ) {
    super(PropertyAmenitiesAndTypeModel);
  }

  async getPropertyDefaultAmenitiesList() {
    const getPropertyAmenities = await this.model.aggregate([
      {
        $lookup: {
          from: 'propertyamenitiestypedocuments',
          localField: 'amenitiesTypeId',
          foreignField: '_id',
          as: 'amenitiesType',
        },
      },
      {
        $unwind: {
          path: '$amenitiesType',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $lookup: {
          from: 'propertyamenitiesdocuments',
          localField: 'amenitiesId',
          foreignField: '_id',
          as: 'amenities',
        },
      },
      {
        $unwind: {
          path: '$amenities',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $match: {
          amenitiesShow: false,
        },
      },
      { $sort: { _id: 1 } },
      {
        $project: {
          _id: '$amenities._id',
          name: '$amenities.name',
          code: '$amenities.code',
          imageUrl: '$amenities.imageUrl',
          propertyAmenitiesTypeId: {
            _id: '$amenitiesType._id',
            name: '$amenitiesType.name',
            code: '$amenitiesType.code',
          },
          amenitiesShow: '$amenitiesShow',
        },
      },
    ]);

    return getPropertyAmenities;
  }

  async getPropertyAmenitiesTypeList() {
    const getAmenitiesType = await this.model.aggregate([
      {
        $lookup: {
          from: 'propertyamenitiestypedocuments',
          localField: 'amenitiesTypeId',
          foreignField: '_id',
          as: 'amenitiesType',
        },
      },
      {
        $unwind: {
          path: '$amenitiesType',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $match: {
          $and: [
            { 'amenitiesType.show': 'property_update' },
            {
              amenitiesShow: {
                $eq: true,
              },
            },
          ],
        },
      },
      {
        $lookup: {
          from: 'propertyamenitiesdocuments',
          localField: 'amenitiesId',
          foreignField: '_id',
          as: 'amenities',
        },
      },
      {
        $unwind: {
          path: '$amenities',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $group: {
          _id: '$amenitiesType._id',
          name: { $first: '$amenitiesType.name' },
          list: {
            $push: {
              _id: '$amenities._id',
              name: '$amenities.name',
              code: '$amenities.code',
              imageUrl: '$amenities.imageUrl',
            },
          },
        },
      },
      { $sort: { _id: 1 } },
      {
        $project: {
          _id: 1,
          name: 1,
          list: 1,
        },
      },
    ]);

    return getAmenitiesType;
  }

  async getPropertyAmenitiesForFilter() {
    const getPropertyAmenities = await this.model.aggregate([
      {
        $lookup: {
          from: 'propertyamenitiestypedocuments',
          localField: 'amenitiesTypeId',
          foreignField: '_id',
          as: 'amenitiesType',
        },
      },
      {
        $unwind: {
          path: '$amenitiesType',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $match: {
          $and: [
            {
              'amenitiesType.show': 'search',
            },
            {
              amenitiesShow: {
                $eq: true,
              },
            },
          ],
        },
      },
      {
        $lookup: {
          from: 'propertyamenitiesdocuments',
          localField: 'amenitiesId',
          foreignField: '_id',
          as: 'amenities',
        },
      },
      {
        $unwind: {
          path: '$amenities',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $group: {
          _id: '$amenitiesType._id',
          name: { $first: '$amenitiesType.name' },
          list: {
            $push: {
              _id: '$amenities._id',
              name: '$amenities.name',
              code: '$amenities.code',
            },
          },
        },
      },
      { $sort: { name: 1 } },
      {
        $project: {
          _id: 1,
          name: 1,
          list: 1,
        },
      },
    ]);

    return getPropertyAmenities;
  }
}
