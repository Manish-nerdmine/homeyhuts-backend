import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { Injectable, Logger } from '@nestjs/common';
import { AbstractRepository, PropertyFileType, PropertyFilesDocument } from '@app/common';

import { DeletePropertyFileDto } from './dto/deletePropertyFiles.dto';
import { Types } from 'joi';

@Injectable()
export class PropertyFilesRepository extends AbstractRepository<PropertyFilesDocument> {
  protected readonly logger = new Logger(PropertyFilesRepository.name);

  constructor(
    @InjectModel(PropertyFilesDocument.name)
    PropertyFilesModel: Model<PropertyFilesDocument>,
  ) {
    super(PropertyFilesModel);
  }

  // Create Property Files
  async createPropertyFiles(propertyDetails: any) {
    const savePropertyFileUrl = await this.model.create(propertyDetails);
    return savePropertyFileUrl;
  }

  // Remove Property files
  async removePropertyFile(deletePropertyFileDto: DeletePropertyFileDto): Promise<any> {
    const { propertyId } = deletePropertyFileDto;

    const typesToQuery = [PropertyFileType.PROPERTYIMAGE, PropertyFileType.PROPERTYCOVER];

    const findCondition = {
      propertyId,
      type: {
        $in: typesToQuery,
      },
    };
    return await this.model.deleteMany(findCondition);
  }

  async removePropertyVerificationFile(deletePropertyFileDto: DeletePropertyFileDto) {
    const { propertyId } = deletePropertyFileDto;

    const typesToQuery = PropertyFileType.PROPERTYVERIFICATION;

    const findCondition = {
      propertyId,
      type: {
        $in: typesToQuery,
      },
    };
    await this.model.deleteMany(findCondition);
    return;
  }

  // get Property Files
  async getPropertyFiles(propertyId) {
    const findCondition = {
      propertyId: propertyId,
      type: {
        $in: [PropertyFileType?.PROPERTYIMAGE, PropertyFileType?.PROPERTYCOVER],
      },
    };
    return await this.model.find(findCondition).exec();
  }

  // Get Property Verification Files
  async getPropertyVerificationFiles(propertyId) {
    const findCondition = {
      propertyId: propertyId,
      type: {
        $in: PropertyFileType?.PROPERTYVERIFICATION,
      },
    };
    return await this.model.find(findCondition).exec();
  }

  // get Property Cover Files For Manage Listing
  async getPropertyCoverFiles({ propertyId }) {
    const findCondition = {
      propertyId: propertyId,
      type: {
        $in: PropertyFileType?.PROPERTYCOVER,
      },
    };
    return await this.model.findOne(findCondition).exec();
  }

  async getPropertyVideo(propertyId) {
    const findCondition = {
      propertyId: propertyId,
      type: {
        $in: PropertyFileType?.PROPERTYVIDEO,
      },
    };
    return await this.model.findOne(findCondition).exec();
  }
}
