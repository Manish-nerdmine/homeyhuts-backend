import { Module } from '@nestjs/common';
import { PropertyAmenitiesService } from './propertyAmenities.service';
import { PropertyAmenitiesController } from './propertyAmenities.controller';
import {
  DatabaseModule,
  PropertyAmenitiesAndTypeDocument,
  PropertyAmenitiesAndTypeSchema,
} from '@app/common';
import { PropertyAmenitiesRepository } from './propertyAmenities.repository';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      { name: PropertyAmenitiesAndTypeDocument.name, schema: PropertyAmenitiesAndTypeSchema },
    ]),
  ],
  controllers: [PropertyAmenitiesController],
  providers: [PropertyAmenitiesService, PropertyAmenitiesRepository],
  exports: [PropertyAmenitiesService, PropertyAmenitiesRepository],
})
export class PropertyAmenitiesModule {}
