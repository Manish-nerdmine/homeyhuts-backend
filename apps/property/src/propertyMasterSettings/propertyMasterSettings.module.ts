import { Module } from '@nestjs/common';
import {
  DatabaseModule,
  PropertyMasterSettingsDocument,
  PropertyMastersSettingsSchema,
} from '@app/common';
import { PropertyMasterSettingsService } from './propertyMasterSettings.service';
import { PropertyMasterSettingsRepository } from './propertyMasterSettings.repository';
import { PropertyMasterSettingsController } from './propertyMasterSettings.controller';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      { name: PropertyMasterSettingsDocument.name, schema: PropertyMastersSettingsSchema },
    ]),
  ],
  controllers: [PropertyMasterSettingsController],
  providers: [PropertyMasterSettingsService, PropertyMasterSettingsRepository],
  exports: [PropertyMasterSettingsService, PropertyMasterSettingsRepository],
})
export class PropertyMasterSettingsModule {}
