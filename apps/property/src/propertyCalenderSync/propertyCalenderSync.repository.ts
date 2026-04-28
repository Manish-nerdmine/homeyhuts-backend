import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { Injectable, Logger } from '@nestjs/common';
import { AbstractRepository, PropertyCalenderSyncDocuments } from '@app/common';
import { PropertyCalenderSyncDto } from './dto/propertyCalenderSync.dto';
import { Types } from 'mongoose';

@Injectable()
export class PropertyCalenderSyncRepository extends AbstractRepository<PropertyCalenderSyncDocuments> {
  protected readonly logger = new Logger(PropertyCalenderSyncRepository.name);

  constructor(
    @InjectModel(PropertyCalenderSyncDocuments.name)
    PropertyCalenderSyncModel: Model<PropertyCalenderSyncDocuments>,
  ) {
    super(PropertyCalenderSyncModel);
  }

  async addUrl(
    propertyId: Types.ObjectId,
    propertyCalenderSyncDto: PropertyCalenderSyncDto,
    otaBlockId?: string,
  ) {
    const exitingPlatefrom = await this.model
      .findOne({
        propertyId: propertyId,
        platform: propertyCalenderSyncDto.platform,
        status: true,
      })
      .exec();
    if (!exitingPlatefrom) {
      return await this.model.create({
        propertyId: propertyId,
        url: propertyCalenderSyncDto.url,
        propertySerialId: propertyCalenderSyncDto.propertySerialId,
        ota: propertyCalenderSyncDto.ota,
        name: propertyCalenderSyncDto.platform,
        otaBlockId: otaBlockId,
      });
    }
    return exitingPlatefrom;
  }

  async getUrl() {
    return await this.model.find({}).exec();
  }

  async getCalenderDisconnected(otaBlockId: string) {
    const data = await this.model.updateMany(
      { otaBlockId: otaBlockId }, // Match by ObjectId
      {
        $set: {
          status: false,
          deleted: true,
        },
      },
      { new: true },
    );
    return data;
  }

  async getPropertyCalendercheck(link: string) {
    return await this.model.findOne({ url: link, status: true, deleted: false }).exec();
  }
}
