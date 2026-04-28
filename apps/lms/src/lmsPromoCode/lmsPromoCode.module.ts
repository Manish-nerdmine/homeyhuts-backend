import { Module } from '@nestjs/common';
import { DatabaseModule, LmsPromoCodeDocument, LmsPromoCodeSchema } from '@app/common';

import { LmsPromocodeController } from './lmsPromoCode.controller';
import { LmsPromocodeService } from './lmsPromoCode.service';
import { LmsPromocodeRepository } from './lmsPromoCode.repository';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([{ name: LmsPromoCodeDocument.name, schema: LmsPromoCodeSchema }]),
  ],
  controllers: [LmsPromocodeController],
  providers: [LmsPromocodeService, LmsPromocodeRepository],
  exports: [LmsPromocodeService, LmsPromocodeRepository],
})
export class LmsPromocodeModule {}
