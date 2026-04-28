import { Module, forwardRef } from '@nestjs/common';
import { PropertyAddressService } from './propertyAddress.service';
import { PropertyAddressController } from './propertyAddress.controller';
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
  PropertyDocument,
  PropertyFilesDocument,
  PropertyFilesSchema,
  PropertyMasterSettingsDocument,
  PropertyMastersSettingsSchema,
  PropertySchema,
  PropertySettingsDocument,
  PropertySettingsSchema,
  PropertyTypeDocument,
  PropertyTypeSchema,
  PropertyUniqueDocument,
  PropertyUniqueSchema,
  PropertyShareViewCountDocument,
  PropertyShareViewCountSchema,
  PropertyViewCountDocument,
  PropertyViewCountSchema,
  PropertyBlockHistoryDocument,
  PropertyBlockHistorySchema,
  PropertyCluster,
  PropertyClusterSchema,
  PropertyClusterMapping,
  PropertyClusterMappingSchema,
  PropertyBookingLeadDocument,
  PropertyBookingLeadSchema,
  PropertyActivityLogDocument,
  PropertyActivityLogSchema,
} from '@app/common';
import { PropertyAddressRepository } from './propertyAddress.repository';
import { PropertyModule } from '../property/property.module';
import { PropertyService } from '../property/property.service';
import { PropertyRepository } from '../property/property.repository';
import { PropertySettingsService } from '../propertySettings/propertySettings.service';
//prettier-ignore
import {
  PropertyMasterSettingsService
} from '../propertyMasterSettings/propertyMasterSettings.service';
import { PropertySettingsRepository } from '../propertySettings/propertySettings.repository';
import { CompanyService } from 'apps/auth/src/company/company.service';
import { CompanyRespository } from 'apps/auth/src/company/company.repository';
import { PropertyFilesService } from '../propertyFiles/propertyFiles.service';
import { CompanyDocument, CompanySchema } from '@app/common/models/company.schema';
import { PropertyFilesRepository } from '../propertyFiles/propertyFiles.repository';
//prettier-ignore
import {
  PropertyMasterSettingsRepository
} from '../propertyMasterSettings/propertyMasterSettings.repository';
import { MastersModule } from 'apps/auth/src/masters/masters.module';
import { PropertyBlockDateService } from '../propertyBlockDate/propertyBlockDate.service';
import { PropertyBlockDateRepository } from '../propertyBlockDate/propertyBlockDate.repository';
import { PropertyBookingLeadRepository } from '../propertyShareCount/propertyBookingLead.repositary';
import { PropertyTypeService } from '../propertyType/propertyType.service';
import { PropertyTypeRepository } from '../propertyType/propertyType.repository';
import { PropertyUniqueService } from '../propertyUnique/propertyUnique.service';
import { PropertyUniqueRepository } from '../propertyUnique/propertyUnique.repository';
import { PropertyAccommodationTypeService } from '../accommodationType/accommodationType.service';
import { PropertyAmenitiesService } from '../propertyAmenities/propertyAmenities.service';
//prettier-ignore
import {
  PropertyAccommodationTypeRepository
} from '../accommodationType/accommodationType.repository';
import { PropertyAmenitiesRepository } from '../propertyAmenities/propertyAmenities.repository';
import { AdminFeesAndTaxService } from '../adminFeesAndTax/adminFeesAndTax.service';
import { AdminFeesAndTaxRepository } from '../adminFeesAndTax/adminFeesAndTax.repository';
import { PropertyShareCountService } from '../propertyShareCount/propertyShareCount.service';
import { PropertyShareViewCountRepository } from '../propertyShareCount/propertyShareCount.repositary';
import { PropertyViewCountService } from '../propertyViewCount/propertyViewCount.service';
import { PropertyViewCountRepository } from '../propertyViewCount/propertyViewCount.repository';
import { PropertyCopyService } from '../propertyCopy/propertyCopy.service';
import { PropertyCopyRepository } from '../propertyCopy/propertyCopy.repository';
import { ChatBotUserQueriesModule } from '../chatBotUserQueries/chatBotUserQueries.module';
import { PropertyManagePriceModule } from '../propertyManagePrice/propertyManagePrice.module';
import { PropertyBlockHistoryService } from '../propertyBlockHistory/propertyBlockHistory.service';
import { PropertyBlockHistoryRepository } from '../propertyBlockHistory/propertyBlockHistory.repository';
import { PropertyClusterService } from '../propertyCluster/propertyCluster.service';
import { PropertyClusterRepository } from '../propertyCluster/propertyCluster.repository';
import { PropertyClusterMappingService } from '../propertyClusterMapping/propertyClusterMapping.service';
import { PropertyClusterMappingRepository } from '../propertyClusterMapping/propertyClusterMapping.repository';
import { PropertySeoModule } from '../propertySeo/propertySeo.module';
@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      { name: PropertyAddressDocument.name, schema: PropertyAddressSchema },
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
      { name: PropertyBlockDateDocument.name, schema: PropertyBlockDateSchema },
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
    MastersModule,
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
    DatabaseModule.forFeature([
      { name: PropertyBlockHistoryDocument.name, schema: PropertyBlockHistorySchema },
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
  controllers: [PropertyAddressController],
  providers: [
    PropertyAddressService,
    PropertyAddressRepository,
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
    PropertyBlockDateService,
    PropertyBlockDateRepository,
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
    PropertyCopyService,
    PropertyCopyRepository,
    PropertyBlockHistoryService,
    PropertyBlockHistoryRepository,
    PropertyClusterService,
    PropertyClusterRepository,
    PropertyClusterMappingService,
    PropertyClusterMappingRepository,
    PropertyBookingLeadRepository,
  ],
  exports: [PropertyAddressService],
})
export class PropertyAddressModule { }
