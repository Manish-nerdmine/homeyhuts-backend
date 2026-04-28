import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { Injectable, Logger } from '@nestjs/common';
import { AbstractRepository, PropertyUniqueDocument } from '@app/common';

@Injectable()
export class PropertyUniqueRepository extends AbstractRepository<PropertyUniqueDocument> {
  protected readonly logger = new Logger(PropertyUniqueRepository.name);

  constructor(
    @InjectModel(PropertyUniqueDocument.name)
    PropertyUniqueModel: Model<PropertyUniqueDocument>,
  ) {
    super(PropertyUniqueModel);
  }

  async getPropertyUniqueList() {
    const getPropertyUniques = await this.model.find().exec();
    return getPropertyUniques;
  }

  async getPropertyUniqueListId() {
    const getPropertyUniquesIdName = await this.model.find().select('name').exec();
    return getPropertyUniquesIdName;
  }
}
