import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { Injectable, Logger } from '@nestjs/common';
import { AbstractRepository } from '@app/common';
import { PropertyTypeDocument } from '@app/common/models/propertyType.schema';

@Injectable()
export class PropertyTypeRepository extends AbstractRepository<PropertyTypeDocument> {
  protected readonly logger = new Logger(PropertyTypeRepository.name);

  constructor(
    @InjectModel(PropertyTypeDocument.name)
    PropertyTypeModel: Model<PropertyTypeDocument>,
  ) {
    super(PropertyTypeModel);
  }

  async getPropertyTypeList() {
    const customOrder = [
      'house',
      'villa',
      'cottage',
      'bunglow',
      'apartment',
      'farmHouse',
      'beachHouse',
      'bedBreakfast',
      'boutiqueHotels',
      'treeHouse',
      'chalet',
      'glamping',
      'uniqueStay',
      'hut',
      'lodge',
      'dome',
      'boatHouse',
      'campsite',
      'destinationWedding',
      'familyResort',
    ];

    const getPropertyType = await this.model.aggregate([
      {
        $match: {
          code: { $in: customOrder },
        },
      },
      {
        $set: {
          indexInCustomOrder: { $indexOfArray: [customOrder, "$code"] }
        }
      },
      {
        $set: {
          sortOrder: {
            $cond: {
              if: { $eq: ["$indexInCustomOrder", -1] }, // Not found in customOrder
              then: 9999, // Push to end
              else: "$indexInCustomOrder"
            }
          }
        }
      },
      {
        $sort: {
          sortOrder: 1,
          name: 1
        }
      },
      {
        $project: {
          _id: 1,
          name: 1,
          imageUrl: 1,
          description: 1,
          code: 1,
          nextPaxCode: 1,
        }
      }
    ]);

    return getPropertyType;
  }

  async getPropertyTypeId() {
    const getPropertyTypeIdName = await this.model.find().select('name').exec();
    return getPropertyTypeIdName;
  }
}
