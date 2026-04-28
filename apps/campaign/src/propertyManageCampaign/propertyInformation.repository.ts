import { Injectable, Logger } from '@nestjs/common';
import { AbstractRepository } from '@app/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { PropertyPatnerListDocument } from '../models';

@Injectable()
export class PropertyBecomePatnerRepository extends AbstractRepository<PropertyPatnerListDocument> {
  protected readonly logger = new Logger(PropertyBecomePatnerRepository.name);

  constructor(
    @InjectModel(PropertyPatnerListDocument.name)
    PropertyBecomePatnerModel: Model<PropertyPatnerListDocument>,
  ) {
    super(PropertyBecomePatnerModel);
  }
}
