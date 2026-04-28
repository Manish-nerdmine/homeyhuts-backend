import { Module } from '@nestjs/common';
import { DatabaseModule } from '@app/common';
import { PropertyPatnerService } from './propertyPatner.services';
import { PropertyPatnerListRepository } from './propertyPatner.repository';
import { PropertyPatnerCampaignController } from './propertyPatner.controller';
import { PropertyBecomePatnerDocument, PropertyBecomePatnerSchema } from '../models/index';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      { name: PropertyBecomePatnerDocument.name, schema: PropertyBecomePatnerSchema },
    ]),
  ],
  controllers: [PropertyPatnerCampaignController],
  providers: [PropertyPatnerService, PropertyPatnerListRepository],
  exports: [PropertyPatnerService],
})
export class PropertyBecomePatnerModule {}
