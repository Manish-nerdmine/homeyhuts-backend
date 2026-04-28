import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { Injectable, Logger } from '@nestjs/common';
import { AbstractRepository, PropertyCategoryDocument } from '@app/common';

@Injectable()
export class PropertyCategoryRepository extends AbstractRepository<PropertyCategoryDocument> {
  protected readonly logger = new Logger(PropertyCategoryRepository.name);

  constructor(
    @InjectModel(PropertyCategoryDocument.name)
    PropertyCategoryModel: Model<PropertyCategoryDocument>,
  ) {
    super(PropertyCategoryModel);
  }

  async getCategory(){
    return this.model.find({}, {name:1, imageUrl: 1, code:1})
  }

}
