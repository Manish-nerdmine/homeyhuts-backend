import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { Injectable, Logger } from '@nestjs/common';
import { AbstractRepository, PropertyMasterSettingsDocument } from '@app/common';

@Injectable()
export class PropertyMasterSettingsRepository extends AbstractRepository<PropertyMasterSettingsDocument> {
  protected readonly logger = new Logger(PropertyMasterSettingsDocument.name);

  constructor(
    @InjectModel(PropertyMasterSettingsDocument.name)
    PropertyMasterSettingsModel: Model<PropertyMasterSettingsDocument>,
  ) {
    super(PropertyMasterSettingsModel);
  }

  async getPropertyMasterSettingsList() {
    const getPropertyMasterSettings = await this.model.find().exec();
    return getPropertyMasterSettings;
  }

  async getMasterSettingsByOptions(options: any) {
    return await this.model.find(options).lean();
  }

  async getMasterSettingsSearchFilter() {
    const getPropertyMasterSettings = await this.model
      .find({ code: 'houseRules' })
      .select('options')
      .exec();

    return getPropertyMasterSettings;
  }
}
