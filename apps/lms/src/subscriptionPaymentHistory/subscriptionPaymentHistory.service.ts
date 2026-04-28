import { Injectable } from '@nestjs/common';
import { CreateSubscriptionPaymentHistoryDto } from './dto/createSubscriptionPaymentHistory.dto';
import { SubscriptionPaymentHistoryRespository } from './subscriptionPaymentHistory.repository';

@Injectable()
export class SubscriptionPaymentHistoryService {
  constructor(
    private readonly subscriptionPaymentHistoryRespository: SubscriptionPaymentHistoryRespository,
  ) {}
  async createSubscriptionPaymentHistory(
    createSubscriptionPaymentHistoryDto: CreateSubscriptionPaymentHistoryDto,
  ) {
    return await this.subscriptionPaymentHistoryRespository.createSubscriptionPayment(
      createSubscriptionPaymentHistoryDto,
    );
  }
}
