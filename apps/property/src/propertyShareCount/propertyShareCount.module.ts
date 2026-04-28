import { Module } from '@nestjs/common';
import { PropertyShareViewCountRepository } from './propertyShareCount.repositary';
import { DatabaseModule, PropertyShareViewCountDocument, PropertyShareViewCountSchema, PropertyBookingLeadDocument, PropertyBookingLeadSchema } from '@app/common';
import { PropertyShareCountService } from './propertyShareCount.service'
import { PropertyBookingLeadRepository } from './propertyBookingLead.repositary';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([{ name: PropertyShareViewCountDocument.name, schema: PropertyShareViewCountSchema }]),
    DatabaseModule.forFeature([{ name: PropertyBookingLeadDocument.name, schema: PropertyBookingLeadSchema }]),
  ],
  providers: [PropertyShareViewCountRepository, PropertyBookingLeadRepository, PropertyShareCountService],
  exports: [PropertyShareCountService, PropertyShareViewCountRepository, PropertyBookingLeadRepository],
})
export class PropertyShareCountViewModule {}
