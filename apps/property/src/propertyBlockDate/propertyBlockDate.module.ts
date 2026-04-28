import {
  AccommodationTypeDocument,
  AccommodationTypeSchema,
  DatabaseModule,
  FeesAndTaxDocument,
  FeesAndTaxSchema,
  PropertyAddressDocument,
  PropertyAddressSchema,
  PropertyAmenitiesAndTypeDocument,
  PropertyAmenitiesAndTypeSchema,
  PropertyBlockDateDocument,
  PropertyBlockDateSchema,
  PropertyBlockHistoryDocument,
  PropertyBlockHistorySchema,
  PropertyBookingLeadDocument,
  PropertyBookingLeadSchema,
  PropertyCluster,
  PropertyClusterMapping,
  PropertyClusterMappingSchema,
  PropertyClusterSchema,
  PropertyDocument,
  PropertyFilesDocument,
  PropertyFilesSchema,
  PropertyMasterSettingsDocument,
  PropertyMastersSettingsSchema,
  PropertySchema,
  PropertySettingsDocument,
  PropertySettingsSchema,
  PropertyShareViewCountDocument,
  PropertyShareViewCountSchema,
  PropertyTypeDocument,
  PropertyTypeSchema,
  PropertyUniqueDocument,
  PropertyUniqueSchema,
  PropertyViewCountDocument,
  PropertyViewCountSchema,
  PropertyActivityLogDocument,
  PropertyActivityLogSchema,
} from '@app/common';
import { Module, forwardRef } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { PropertyModule } from '../property/property.module';
import { PropertyRepository } from '../property/property.repository';
import { PropertyService } from '../property/property.service';
import { PropertyAddressService } from '../propertyAddress/propertyAddress.service';
import { PropertySettingsService } from '../propertySettings/propertySettings.service';
import { PropertyBlockDateController } from './propertyBlockDate.controller';
import { PropertyBlockDateRepository } from './propertyBlockDate.repository';
import { PropertyBlockDateService } from './propertyBlockDate.service';
//prettier-ignore
import { PropertyAddressRepository } from '../propertyAddress/propertyAddress.repository';
import {
  PropertyMasterSettingsService
} from '../propertyMasterSettings/propertyMasterSettings.service';
import { PropertySettingsRepository } from '../propertySettings/propertySettings.repository';
//prettier-ignore
import { CompanyDocument, CompanySchema } from '@app/common/models/company.schema';
import { CompanyRespository } from 'apps/auth/src/company/company.repository';
import { CompanyService } from 'apps/auth/src/company/company.service';
import { PropertyAccommodationTypeService } from '../accommodationType/accommodationType.service';
import { PropertyFilesRepository } from '../propertyFiles/propertyFiles.repository';
import { PropertyFilesService } from '../propertyFiles/propertyFiles.service';
import {
  PropertyMasterSettingsRepository
} from '../propertyMasterSettings/propertyMasterSettings.repository';
import { PropertyTypeRepository } from '../propertyType/propertyType.repository';
import { PropertyTypeService } from '../propertyType/propertyType.service';
import { PropertyUniqueRepository } from '../propertyUnique/propertyUnique.repository';
import { PropertyUniqueService } from '../propertyUnique/propertyUnique.service';
//prettier-ignore
import {
  PropertyAccommodationTypeRepository
} from '../accommodationType/accommodationType.repository';
import { AdminFeesAndTaxRepository } from '../adminFeesAndTax/adminFeesAndTax.repository';
import { AdminFeesAndTaxService } from '../adminFeesAndTax/adminFeesAndTax.service';
import { ChatBotUserQueriesModule } from '../chatBotUserQueries/chatBotUserQueries.module';
import { PropertyAmenitiesRepository } from '../propertyAmenities/propertyAmenities.repository';
import { PropertyAmenitiesService } from '../propertyAmenities/propertyAmenities.service';
import { PropertyBlockHistoryRepository } from '../propertyBlockHistory/propertyBlockHistory.repository';
import { PropertyBlockHistoryService } from '../propertyBlockHistory/propertyBlockHistory.service';
import { PropertyClusterRepository } from '../propertyCluster/propertyCluster.repository';
import { PropertyClusterService } from '../propertyCluster/propertyCluster.service';
import { PropertyClusterMappingRepository } from '../propertyClusterMapping/propertyClusterMapping.repository';
import { PropertyClusterMappingService } from '../propertyClusterMapping/propertyClusterMapping.service';
import { PropertyCopyRepository } from '../propertyCopy/propertyCopy.repository';
import { PropertyCopyService } from '../propertyCopy/propertyCopy.service';
import { PropertyManagePriceModule } from '../propertyManagePrice/propertyManagePrice.module';
import { PropertyBookingLeadRepository } from '../propertyShareCount/propertyBookingLead.repositary';
import { PropertyShareViewCountRepository } from '../propertyShareCount/propertyShareCount.repositary';
import { PropertyShareCountService } from '../propertyShareCount/propertyShareCount.service';
import { PropertyViewCountRepository } from '../propertyViewCount/propertyViewCount.repository';
import { PropertyViewCountService } from '../propertyViewCount/propertyViewCount.service';
import { PropertySeoModule } from '../propertySeo/propertySeo.module';
@Module({
  imports: [
    EventEmitterModule,
    DatabaseModule,
    DatabaseModule.forFeature([
      { name: PropertyBlockDateDocument.name, schema: PropertyBlockDateSchema },
    ]),
    forwardRef(() => PropertyModule),
    DatabaseModule.forFeature([{ name: PropertyDocument.name, schema: PropertySchema }]),
    DatabaseModule.forFeature([
      { name: PropertySettingsDocument.name, schema: PropertySettingsSchema },
    ]),
    DatabaseModule.forFeature([
      { name: PropertyMasterSettingsDocument.name, schema: PropertyMastersSettingsSchema },
    ]),
    DatabaseModule.forFeature([{ name: CompanyDocument.name, schema: CompanySchema }]),
    DatabaseModule.forFeature([{ name: PropertyFilesDocument.name, schema: PropertyFilesSchema }]),
    DatabaseModule.forFeature([
      { name: PropertyAddressDocument.name, schema: PropertyAddressSchema },
    ]),
    DatabaseModule.forFeature([
      { name: PropertyBlockHistoryDocument.name, schema: PropertyBlockHistorySchema },
    ]),
    DatabaseModule.forFeature([{ name: PropertyTypeDocument.name, schema: PropertyTypeSchema }]),
    DatabaseModule.forFeature([
      { name: PropertyUniqueDocument.name, schema: PropertyUniqueSchema },
    ]),
    DatabaseModule.forFeature([
      { name: AccommodationTypeDocument.name, schema: AccommodationTypeSchema },
    ]),
    DatabaseModule.forFeature([
      {
        name: PropertyAmenitiesAndTypeDocument.name,
        schema: PropertyAmenitiesAndTypeSchema,
      },
    ]),
    DatabaseModule.forFeature([
      {
        name: FeesAndTaxDocument.name,
        schema: FeesAndTaxSchema,
      },
    ]),
    DatabaseModule.forFeature([
      {
        name: PropertyShareViewCountDocument.name,
        schema: PropertyShareViewCountSchema,
      },
    ]),
    DatabaseModule.forFeature([
      {
        name: PropertyViewCountDocument.name,
        schema: PropertyViewCountSchema,
      },
    ]),
    DatabaseModule.forFeature([{ name: PropertyCluster.name, schema: PropertyClusterSchema }]),
    DatabaseModule.forFeature([
      { name: PropertyClusterMapping.name, schema: PropertyClusterMappingSchema },
    ]),
    DatabaseModule.forFeature([{ name: PropertyBookingLeadDocument.name, schema: PropertyBookingLeadSchema }]),
    DatabaseModule.forFeature([
      { name: PropertyActivityLogDocument.name, schema: PropertyActivityLogSchema },
    ]),
    ChatBotUserQueriesModule,
    PropertyManagePriceModule,
    PropertySeoModule,
  ],
  controllers: [PropertyBlockDateController],
  providers: [
    PropertyBlockDateService,
    PropertyBlockDateRepository,
    PropertyService,
    PropertyRepository,
    PropertySettingsService,
    PropertyAddressService,
    PropertyMasterSettingsService,
    PropertySettingsRepository,
    PropertyAddressRepository,
    PropertyMasterSettingsRepository,
    CompanyService,
    CompanyRespository,
    PropertyFilesService,
    PropertyFilesRepository,
    PropertyTypeService,
    PropertyTypeRepository,
    PropertyUniqueService,
    PropertyUniqueRepository,
    PropertyAccommodationTypeService,
    PropertyAccommodationTypeRepository,
    PropertyAmenitiesService,
    PropertyAmenitiesRepository,
    AdminFeesAndTaxService,
    AdminFeesAndTaxRepository,
    PropertyShareCountService,
    PropertyShareViewCountRepository,
    PropertyViewCountService,
    PropertyViewCountRepository,
    PropertyCopyRepository,
    PropertyCopyService,
    PropertyBlockHistoryService,
    PropertyBlockHistoryRepository,
    PropertyClusterService,
    PropertyClusterRepository,
    PropertyClusterMappingService,
    PropertyClusterMappingRepository,
    PropertyBookingLeadRepository,
  ],
  exports: [PropertyBlockDateService, PropertyBlockDateRepository],
})
export class PropertyBlockDateModule { }
