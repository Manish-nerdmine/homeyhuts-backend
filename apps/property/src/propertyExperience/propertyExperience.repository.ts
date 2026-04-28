import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { Injectable, Logger } from '@nestjs/common';
import { AbstractRepository } from '@app/common';
import { PropertyExperienceDocument } from '@app/common/models/propertyExperience.schema';

@Injectable()
export class PropertyExperienceRepository extends AbstractRepository<PropertyExperienceDocument> {
  protected readonly logger = new Logger(PropertyExperienceRepository.name);

  constructor(
    @InjectModel(PropertyExperienceDocument.name)
    PropertyTypeModel: Model<PropertyExperienceDocument>,
  ) {
    super(PropertyTypeModel);
  }

  async getPropertyExperienceList() {
    const getPropertyExperience = await this.model.find().exec();
    return getPropertyExperience;
  }
}
