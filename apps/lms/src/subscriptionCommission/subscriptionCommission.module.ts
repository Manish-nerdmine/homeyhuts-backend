import { Module } from '@nestjs/common';
import { DatabaseModule } from '@app/common';
import {
  SubscriptionCommissionDocument,
  SubscriptionCommissionSchema,
} from '@app/common/models/SubscriptionCommission.schema';

import { SubscriptionCommissionService } from './subscriptionCommission.service';
import { SubscriptionCommissionRespository } from './subscriptionCommission.repository';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      { name: SubscriptionCommissionDocument.name, schema: SubscriptionCommissionSchema },
    ]),
  ],
  providers: [SubscriptionCommissionService, SubscriptionCommissionRespository],
  exports: [SubscriptionCommissionService, SubscriptionCommissionRespository],
})
export class SubscriptionCommissionModule {}
