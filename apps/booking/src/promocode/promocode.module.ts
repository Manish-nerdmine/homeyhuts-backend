import { Module } from '@nestjs/common';
import { DatabaseModule } from '@app/common';

import { PromocodeService } from './promocode.service';
import { PromocodeController } from './promocode.controller';
import { PromocodeRepository } from './promocode.repository';

import { PromoCodeDocument, PromoCodeSchema } from '../models';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([{ name: PromoCodeDocument.name, schema: PromoCodeSchema }]),
  ],
  controllers: [PromocodeController],
  providers: [PromocodeService, PromocodeRepository],
  exports: [PromocodeService, PromocodeRepository],
})
export class PromocodeModule {}
