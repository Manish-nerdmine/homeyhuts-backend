import { Module } from '@nestjs/common';
import {
  DatabaseModule,
  BookingMasterCommissionSchema,
  BookingMasterCommissionDocument,
} from '@app/common';

import { CommissionController } from './commission.controller';
import { CommissionRepository } from './commission.repository';
import { CommissionService } from './commission.service';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      { name: BookingMasterCommissionDocument.name, schema: BookingMasterCommissionSchema },
    ]),
  ],
  controllers: [CommissionController],
  providers: [CommissionService, CommissionRepository],
  exports: [CommissionService, CommissionRepository],
})
export class CommissionModule {}
