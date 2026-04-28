import { Module, forwardRef } from '@nestjs/common';

import { LmsModule } from '../lms.module';
//prettier-ignore
import { 
  SubscriptionPaymentHistoryModule
 } from '../subscriptionPaymentHistory/subscriptionPaymentHistory.module';
//prettier-ignore
import { 
  SubscriptionPaymentHistoryService
 } from '../subscriptionPaymentHistory/subscriptionPaymentHistory.service';

 import { ExpertModule } from '../expertContent/expertContent.module'
import { SubscriptionWebhookService } from './subscriptionWebhook.service';
import { SubscriptionWebhookController } from './subscriptionWebhook.controller';

@Module({
  imports: [ExpertModule, SubscriptionPaymentHistoryModule, forwardRef(() => LmsModule)],
  controllers: [SubscriptionWebhookController],
  providers: [SubscriptionWebhookService, SubscriptionPaymentHistoryService, ExpertModule],
  exports: [ExpertModule],
})
export class SubscriptionWebhookModule {}
