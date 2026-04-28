import { Module } from '@nestjs/common';
import { PropertyListService, PropertySearchService } from './propertySearch.service';
import { PropertySearchController } from './propertySearch.controller';
import { PropertyBlockDateModule } from '../propertyBlockDate/propertyBlockDate.module';
import {
  DatabaseModule,
  FeesAndTaxDocument,
  FeesAndTaxSchema,
  PropertyAddressDocument,
  PropertyAddressSchema,
  PropertyDocument,
  PropertySchema,
} from '@app/common';

import { PropertyAddressRepository } from '../propertyAddress/propertyAddress.repository';
import { AdminFeesAndTaxService } from '../adminFeesAndTax/adminFeesAndTax.service';
import { AdminFeesAndTaxRepository } from '../adminFeesAndTax/adminFeesAndTax.repository';
import { PropertyModule } from '../property/property.module';

@Module({
  imports: [
    PropertyBlockDateModule,
    DatabaseModule,
    DatabaseModule.forFeature([{ name: PropertyDocument.name, schema: PropertySchema }]),
    DatabaseModule.forFeature([
      { name: PropertyAddressDocument.name, schema: PropertyAddressSchema },
    ]),
    DatabaseModule.forFeature([
      {
        name: FeesAndTaxDocument.name,
        schema: FeesAndTaxSchema,
      },
    ]),
    PropertyModule,
  ],
  controllers: [PropertySearchController],
  providers: [
    PropertySearchService,
    PropertyListService,
    PropertyAddressRepository,
    AdminFeesAndTaxService,
    AdminFeesAndTaxRepository,
  ],
  exports: [PropertyBlockDateModule],
})
export class PropertySearchModuleV3 {}
