import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { AbstractRepository } from '@app/common';
import { Injectable, Logger } from '@nestjs/common';
import { TripHighlightDocument } from '../models';

@Injectable()
export class TripHighlighlightRepository extends AbstractRepository<TripHighlightDocument> {
  protected readonly logger = new Logger(TripHighlighlightRepository.name);

  constructor(
    @InjectModel(TripHighlightDocument.name)
    TripHighlightModel: Model<TripHighlightDocument>,
  ) {
    super(TripHighlightModel);
  }
}
