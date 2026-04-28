import { Module } from '@nestjs/common';
import { BookingOtherOTAService } from './bookingOtherOTAservice';
import { DatabaseModule } from '@app/common';
import {
  BookingOtherOTASchema,
  BookingOtherOTADocument,
} from '@app/common/models/bookingOtherOTAs.schema';
import { OtherOTALogDocument, OtherOTALogSchema } from '@app/common/models/otherOTALog.schema';
import { BookingOtherOTARespository } from './bookingOtherOTA.repository';
import { BookingOtherOTAController } from './bookingOtherOTA.controller';
import { OtherOTALogRepository } from './otherOTALog.repository';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      { name: BookingOtherOTADocument.name, schema: BookingOtherOTASchema },
      { name: OtherOTALogDocument.name, schema: OtherOTALogSchema },
    ]),
  ],
  controllers: [BookingOtherOTAController],
  providers: [BookingOtherOTAService, BookingOtherOTARespository, OtherOTALogRepository],
  exports: [BookingOtherOTAService, BookingOtherOTARespository, OtherOTALogRepository],
})
export class BookingOtherOTAModule { }
