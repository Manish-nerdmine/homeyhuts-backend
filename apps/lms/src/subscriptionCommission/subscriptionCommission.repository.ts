import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { AbstractRepository } from '@app/common';
import { Injectable, Logger } from '@nestjs/common';
import { SubscriptionCommissionDocument } from '@app/common/models/SubscriptionCommission.schema';
import { CreateSubscriptionCommissionDto } from './dto/createSubscriptionCommission.dto';

@Injectable()
export class SubscriptionCommissionRespository extends AbstractRepository<SubscriptionCommissionDocument> {
  protected readonly logger = new Logger(SubscriptionCommissionDocument.name);

  constructor(
    @InjectModel(SubscriptionCommissionDocument.name)
    subscriptionCommissionModel: Model<SubscriptionCommissionDocument>,
  ) {
    super(subscriptionCommissionModel);
  }

  async createSubscriptionCommission(
    createSubscriptionCommissionDto: CreateSubscriptionCommissionDto,
  ) {
    return await this.model.create(createSubscriptionCommissionDto);
  }
}
