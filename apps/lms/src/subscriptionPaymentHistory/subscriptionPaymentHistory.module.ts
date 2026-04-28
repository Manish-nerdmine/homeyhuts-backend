import { Module } from '@nestjs/common';
import { SubscriptionPaymentHistoryService } from './subscriptionPaymentHistory.service';
import {
  SubscriptionPaymentHistoryDocument,
  SubscriptionPaymentHistorySchema,
} from '@app/common/models/subscriptionPaymentHistory.schema';
import { DatabaseModule } from '@app/common';
import { SubscriptionPaymentHistoryRespository } from './subscriptionPaymentHistory.repository';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      { name: SubscriptionPaymentHistoryDocument.name, schema: SubscriptionPaymentHistorySchema },
    ]),
  ],
  providers: [SubscriptionPaymentHistoryService, SubscriptionPaymentHistoryRespository],
  exports: [SubscriptionPaymentHistoryService, SubscriptionPaymentHistoryRespository],
})
export class SubscriptionPaymentHistoryModule {}
