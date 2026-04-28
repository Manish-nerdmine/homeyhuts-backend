import { Injectable } from '@nestjs/common';

import { SubscriptionCommissionRespository } from './subscriptionCommission.repository';
import { CreateSubscriptionCommissionDto } from './dto/createSubscriptionCommission.dto';

@Injectable()
export class SubscriptionCommissionService {
  constructor(
    private readonly subscriptionCommissionRespository: SubscriptionCommissionRespository,
  ) {}

  async createSubscriptionCommission(
    createSubscriptionCommissionDto: CreateSubscriptionCommissionDto,
  ) {
    return await this.subscriptionCommissionRespository.createSubscriptionCommission(
      createSubscriptionCommissionDto,
    );
  }
}
