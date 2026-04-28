import { AbstractRepository, PropertySettingsDocument } from '@app/common';
import { Injectable, Logger, UnprocessableEntityException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ObjectId } from 'mongodb';
import { Model, Types } from 'mongoose';
import { GetPropertySettingsDto } from './dto/getPropertySettings.dto';
import { SortFeaturedPropertyDto } from './dto/sortFeaturedProperty.dto';

@Injectable()
export class PropertySettingsRepository extends AbstractRepository<PropertySettingsDocument> {
  protected readonly logger = new Logger(PropertySettingsRepository.name);

  constructor(
    @InjectModel(PropertySettingsDocument.name)
    PropertySettingsModel: Model<PropertySettingsDocument>,
  ) {
    super(PropertySettingsModel);
  }

  async createPropertySettings(newPropertySetting: any) {
    const settingsValue = newPropertySetting[0];
    const propertyId = settingsValue?.propertyId;

    await this.model
      .updateMany(
        {
          propertyId: propertyId,
          propertyMasterSettingsId: {
            $in: newPropertySetting?.map((el) => el?.propertyMasterSettingsId),
          },
        },
        { $set: { status: false } },
      )
      .exec();

    const createPropertySettings = await this.model.create(newPropertySetting);

    if (createPropertySettings) {
      return createPropertySettings;
    }
    throw new UnprocessableEntityException('Property Settings is Not Created');
  }

  async getPropertySettingsList(getPropertySettingsDto: GetPropertySettingsDto) {
    const { propertyId } = getPropertySettingsDto;
    const findCondition = {
      propertyId: propertyId,
      status: true,
    };
    return await this.model.find(findCondition).populate('propertyMasterSettingsId').lean();
  }

  async updateExistingValueStatus(propertyId, propertyMasterSettingsIds) {
    await this.model
      .updateMany(
        {
          propertyId: propertyId,
          propertyMasterSettingsId: { $in: propertyMasterSettingsIds },
          status: true,
        },
        { $set: { status: false } },
      )
      .exec();
  }

  async getPropertySettings(propertyId: Types.ObjectId[]) {
    const propertySettings = await this.model
      .find({ propertyId, status: true, deleted: false })
      .select(['propertyMasterSettingsId', 'value'])
      .exec();
    return propertySettings;
  }

  async getSettingUsingMasetrSettingsId(
    propertyId: Types.ObjectId,
    propertyMasterSettingId: Types.ObjectId,
  ) {
    const propertySettings = await this.model
      .findOne({
        propertyId,
        propertyMasterSettingsId: propertyMasterSettingId,
        status: true,
        deleted: false,
      })
      .select(['_id', 'propertyMasterSettingsId', 'value'])
      .exec();
    return propertySettings;
  }

  async sortFeaturedProperty(
    featuredMasterId: string,
    sortFeaturedProperty: SortFeaturedPropertyDto,
  ) {
    const { propertyId, newSortOrder } = sortFeaturedProperty;

    // Get the current property's sort order
    const propertyOrder = await this.model.findOne({
      propertyId: new ObjectId(propertyId),
      propertyMasterSettingsId: new ObjectId(featuredMasterId),
      status: true,
    });

    const oldSortOrder = propertyOrder?.value?.sortOrder;
    if (oldSortOrder === undefined) {
      throw new UnprocessableEntityException('Property not found or has no sort order');
    }

    const propertyMovedUp = oldSortOrder > newSortOrder;
    const sortOrderToUpdatePropertiesCondition = propertyMovedUp
      ? { $gte: newSortOrder, $lt: oldSortOrder }
      : { $gt: oldSortOrder, $lte: newSortOrder };

    console.log('oldSortOrder:', oldSortOrder);
    console.log(
      'newSortOrder:',
      newSortOrder,
      'sortOrderToUpdatePropertiesCondition:',
      sortOrderToUpdatePropertiesCondition,
    );
    console.log('propertyMovedUp:', propertyMovedUp, featuredMasterId);

    // First, count the total properties to update for performance monitoring
    const totalPropertiesToUpdate = await this.model.countDocuments({
      propertyMasterSettingsId: new ObjectId(featuredMasterId),
      // 'value.show': true,
      'value.sortOrder': sortOrderToUpdatePropertiesCondition,
      status: true,
    });

    console.log(`Processing ${totalPropertiesToUpdate} properties for sort order update`);

    if (totalPropertiesToUpdate > 0) {
      // For large datasets, use cursor-based processing with batching
      if (totalPropertiesToUpdate > 100) {
        await this.processSortOrderInBatches(
          featuredMasterId,
          sortOrderToUpdatePropertiesCondition,
          propertyMovedUp,
        );
      } else {
        // For smaller datasets, use the direct approach
        await this.processSortOrderDirect(
          featuredMasterId,
          sortOrderToUpdatePropertiesCondition,
          propertyMovedUp,
        );
      }
    }

    // Update the moved property's sort order
    await this.model.updateOne(
      {
        propertyId: new ObjectId(propertyId),
        propertyMasterSettingsId: new ObjectId(featuredMasterId),
        status: true,
      },
      {
        $set: {
          'value.sortOrder': newSortOrder,
          updatedAt: new Date(),
        },
      },
    );

    return { message: 'Order Sorted Successfully!' };
  }

  private async processSortOrderDirect(
    featuredMasterId: string,
    sortOrderCondition: any,
    propertyMovedUp: boolean,
  ) {
    // Get all properties that need their sort order updated
    const propertiesToUpdate = await this.model
      .find({
        propertyMasterSettingsId: new ObjectId(featuredMasterId),
        'value.sortOrder': sortOrderCondition,
        status: true,
      })
      .lean();

    if (propertiesToUpdate.length > 0) {
      const createObj = [];
      const bulkOps = [];

      // Process each property that needs updating
      propertiesToUpdate.forEach((property) => {
        // Create new setting with updated sort order
        createObj.push({
          _id: new Types.ObjectId(),
          propertyMasterSettingsId: new ObjectId(featuredMasterId),
          propertyId: new ObjectId(property.propertyId),
          value: {
            show: true,
            sortOrder: propertyMovedUp
              ? property.value.sortOrder + 1
              : property.value.sortOrder - 1,
          },
          status: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        });

        // Mark old setting as inactive
        bulkOps.push({
          updateOne: {
            filter: { _id: new ObjectId(property._id) },
            update: { $set: { status: false, updatedAt: new Date() } },
          },
        });
      });
      console.log('createObj:', createObj);
      console.log('bulkOps:', bulkOps);

      // Execute bulk operations
      if (bulkOps.length > 0) {
        await this.model.bulkWrite(bulkOps, { ordered: false });
      }

      // Insert new settings
      if (createObj.length > 0) {
        await this.model.insertMany(createObj, { ordered: false });
      }
    }
  }

  private async processSortOrderInBatches(
    featuredMasterId: string,
    sortOrderCondition: any,
    propertyMovedUp: boolean,
  ) {
    const BATCH_SIZE = 100;
    let processedCount = 0;

    // Use cursor for memory-efficient processing of large datasets
    const cursor = this.model
      .find({
        propertyMasterSettingsId: new ObjectId(featuredMasterId),
        'value.show': true,
        'value.sortOrder': sortOrderCondition,
        status: true,
      })
      .lean()
      .cursor();

    const batch = [];

    for (let property = await cursor.next(); property != null; property = await cursor.next()) {
      batch.push(property);

      // Process batch when it reaches the batch size
      if (batch.length >= BATCH_SIZE) {
        await this.processBatch(batch, featuredMasterId, propertyMovedUp);
        processedCount += batch.length;
        console.log(`Processed ${processedCount} properties so far...`);
        batch.length = 0; // Clear the batch
      }
    }

    // Process remaining properties in the last batch
    if (batch.length > 0) {
      await this.processBatch(batch, featuredMasterId, propertyMovedUp);
      processedCount += batch.length;
      console.log(`Completed processing ${processedCount} properties`);
    }

    await cursor.close();
  }

  private async processBatch(
    properties: any[],
    featuredMasterId: string,
    propertyMovedUp: boolean,
  ) {
    const createObj = [];
    const bulkOps = [];

    // Process each property in the batch
    properties.forEach((property) => {
      // Create new setting with updated sort order
      createObj.push({
        _id: new Types.ObjectId(),
        propertyMasterSettingsId: new ObjectId(featuredMasterId),
        propertyId: new ObjectId(property.propertyId),
        value: {
          show: true,
          sortOrder: propertyMovedUp ? property.value.sortOrder + 1 : property.value.sortOrder - 1,
        },
        status: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      // Mark old setting as inactive
      bulkOps.push({
        updateOne: {
          filter: { _id: new ObjectId(property._id) },
          update: { $set: { status: false, updatedAt: new Date() } },
        },
      });
    });

    try {
      // Execute bulk operations with error handling
      if (bulkOps.length > 0) {
        await this.model.bulkWrite(bulkOps, {
          ordered: false,
          writeConcern: { w: 'majority', j: true },
        });
      }

      // Insert new settings
      if (createObj.length > 0) {
        await this.model.insertMany(createObj, {
          ordered: false,
          // writeConcern: { w: 'majority', j: true }
        });
      }
    } catch (error) {
      console.error(`Error processing batch of ${properties.length} properties:`, error);
      throw new UnprocessableEntityException(
        `Failed to update sort order for batch: ${error.message}`,
      );
    }
  }
  async createMultipleSettings(newPropertySettings: PropertySettingsDocument[]) {
    const createdSettings = await this.model.create(newPropertySettings);
    return createdSettings;
  }
}
