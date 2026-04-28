import { Module } from '@nestjs/common';
import {
  DatabaseModule,
  PropertySeoDocument,
  PropertySeoSchema,
  PropertyDocument,
  PropertySchema,
  PropertyAddressDocument,
  PropertyAddressSchema,
  PropertyTypeDocument,
  PropertyTypeSchema,
  PropertyAmenitiesDocument,
  PropertyAmenitiesSchema,
  PropertyUniqueDocument,
  PropertyUniqueSchema,
} from '@app/common';
import { PropertySeoController } from './propertySeo.controller';
import { PropertySeoService } from './propertySeo.service';
import { PropertySeoRepository } from './propertySeo.repository';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      { name: PropertySeoDocument.name, schema: PropertySeoSchema },
    ]),
    DatabaseModule.forFeature([
      { name: PropertyDocument.name, schema: PropertySchema },
    ]),
    DatabaseModule.forFeature([
      { name: PropertyAddressDocument.name, schema: PropertyAddressSchema },
    ]),
    DatabaseModule.forFeature([
      { name: PropertyTypeDocument.name, schema: PropertyTypeSchema },
    ]),
    DatabaseModule.forFeature([
      { name: PropertyAmenitiesDocument.name, schema: PropertyAmenitiesSchema },
    ]),
    DatabaseModule.forFeature([
      { name: PropertyUniqueDocument.name, schema: PropertyUniqueSchema },
    ]),
  ],
  controllers: [PropertySeoController],
  providers: [PropertySeoService, PropertySeoRepository],
  exports: [PropertySeoService],
})
export class PropertySeoModule {}
