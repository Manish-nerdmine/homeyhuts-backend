import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { AbstractRepository } from '@app/common';
import { Injectable, Logger } from '@nestjs/common';
import { CreateSubscriptionPaymentHistoryDto } from './dto/createSubscriptionPaymentHistory.dto';
//prettier-ignore
import { 
  SubscriptionPaymentHistoryDocument
 } from '@app/common/models/subscriptionPaymentHistory.schema';

@Injectable()
export class SubscriptionPaymentHistoryRespository extends AbstractRepository<SubscriptionPaymentHistoryDocument> {
  protected readonly logger = new Logger(SubscriptionPaymentHistoryDocument.name);

  constructor(
    @InjectModel(SubscriptionPaymentHistoryDocument.name)
    subscriptionPaymentHistoryModel: Model<SubscriptionPaymentHistoryDocument>,
  ) {
    super(subscriptionPaymentHistoryModel);
  }

  async createSubscriptionPayment(
    createSubscriptionPaymentHistoryDto: CreateSubscriptionPaymentHistoryDto,
  ) {
    return await this.model.create(createSubscriptionPaymentHistoryDto);
  }
}
