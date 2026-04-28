import { Module } from '@nestjs/common';
import { DatabaseModule } from '@app/common';
import { PropertyListCampaignController } from './propertyInformation.controller';
import { PropertyBecomePatnerRepository } from './propertyInformation.repository';
import { PropertyBecomePatnerService } from './propertyInformation.services';
import { PropertyPatnerListDocument, PropertyPatnerListSchema } from '../models/index';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      { name: PropertyPatnerListDocument.name, schema: PropertyPatnerListSchema },
    ]),
  ],
  controllers: [PropertyListCampaignController],
  providers: [PropertyBecomePatnerService, PropertyBecomePatnerRepository],
  exports: [PropertyBecomePatnerService],
})
export class PropertyPatnerListModule {}
