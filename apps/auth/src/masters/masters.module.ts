import { Module } from '@nestjs/common';
import { DatabaseModule } from '@app/common';
import {
  CountryDocument,
  CountrySchema,
  StateDocument,
  StateSchema,
  TimeZoneDocument,
  TimeZoneSchema,
} from '@app/common/models/country.schema';

import { MastersController } from './masters.controller';
import { MastersService } from './masters.service';
import { CountryRepository } from './country.repository';
import { StateRepository } from './state.repository';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      {
        name: CountryDocument.name,
        schema: CountrySchema,
      },
    ]),
    DatabaseModule.forFeature([
      {
        name: StateDocument.name,
        schema: StateSchema,
      },
    ]),
    DatabaseModule.forFeature([
      {
        name: TimeZoneDocument.name,
        schema: TimeZoneSchema,
      },
    ]),
  ],
  controllers: [MastersController],
  providers: [MastersService, CountryRepository, StateRepository],
  exports: [MastersService],
})
export class MastersModule {}
