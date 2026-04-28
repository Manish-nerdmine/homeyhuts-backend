import { Injectable, Logger } from '@nestjs/common';
import { AbstractRepository } from '@app/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import { CampaignEntry } from '../models';

@Injectable()
export class CampaignEntitsRepository extends AbstractRepository<CampaignEntry> {
  protected readonly logger = new Logger(CampaignEntitsRepository.name);

  constructor(
    @InjectModel(CampaignEntry.name)
    CampaignEntryModel: Model<CampaignEntry>,
  ) {
    super(CampaignEntryModel);
  }
}
