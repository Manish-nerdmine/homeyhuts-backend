import { Injectable, Logger } from '@nestjs/common';
import { AbstractRepository } from '@app/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CampaignType } from '../models';
@Injectable()
export class CampaignTypeRepository extends AbstractRepository<CampaignType> {
  protected readonly logger = new Logger(CampaignTypeRepository.name);

  constructor(
    @InjectModel(CampaignType.name)
    CampaignTypeModel: Model<CampaignType>,
  ) {
    super(CampaignTypeModel);
  }
}
