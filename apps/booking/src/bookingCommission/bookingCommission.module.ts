import { Module } from '@nestjs/common';
import { BookingCommissionService } from './bookingCommission.service';
import { DatabaseModule } from '@app/common';
import {
  BookingCommissionSchema,
  BookingCommissionDocument,
} from '@app/common/models/bookingCommission.schema';
import { BookingCommissionRespository } from './bookingCommission.repository';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      { name: BookingCommissionDocument.name, schema: BookingCommissionSchema },
    ]),
  ],
  providers: [BookingCommissionService, BookingCommissionRespository],
  exports: [BookingCommissionService, BookingCommissionRespository],
})
export class BookingCommissionModule {}
