import { Injectable, Logger } from '@nestjs/common';
import { AbstractRepository } from '@app/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { PropertyBecomePatnerDocument } from '../models';

@Injectable()
export class PropertyPatnerListRepository extends AbstractRepository<PropertyBecomePatnerDocument> {
  protected readonly logger = new Logger(PropertyPatnerListRepository.name);

  constructor(
    @InjectModel(PropertyBecomePatnerDocument.name)
    PropertyBecomePatnerModel: Model<PropertyBecomePatnerDocument>,
  ) {
    super(PropertyBecomePatnerModel);
  }
}
