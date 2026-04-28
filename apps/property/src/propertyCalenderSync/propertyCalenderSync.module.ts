import { Module } from '@nestjs/common';
import { PropertyCalenderSyncService } from './propertyCalenderSync.service';
import { OtherOtaMasterRepository } from './otherOTAmaster.repository';
import { PropertyModule } from '../property/property.module';
import {  PropertyBlockDateModule } from '../propertyBlockDate/propertyBlockDate.module'
import {
  DatabaseModule,
  PropertyCalenderSyncDocuments,
  PropertyCalenderSyncSchema,
  OTAMasterDocument,
  OTAMasterSchema
} from '@app/common';
import { PropertyCalenderSyncRepository } from './propertyCalenderSync.repository';
import { PropertyCalenderSyncController } from './propertyCalenderSync.controller';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      { name: PropertyCalenderSyncDocuments.name, schema: PropertyCalenderSyncSchema },
    ]),
    DatabaseModule.forFeature([
      { name: OTAMasterDocument.name, schema: OTAMasterSchema },
    ]),
    PropertyModule,
    PropertyBlockDateModule
  ],
  controllers: [PropertyCalenderSyncController],
  providers: [PropertyCalenderSyncService, PropertyCalenderSyncRepository,OtherOtaMasterRepository ],
  exports: []
})

export class PropertyCalenderSyncModule {}

