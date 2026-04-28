import { Injectable, Logger } from '@nestjs/common';
import { AbstractRepository } from '@app/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Campaign } from '../models';

@Injectable()
export class CampaignRepository extends AbstractRepository<Campaign> {
  protected readonly logger = new Logger(CampaignRepository.name);

  constructor(
    @InjectModel(Campaign.name)
    CampaignModel: Model<Campaign>,
  ) {
    super(CampaignModel);
  }
}
