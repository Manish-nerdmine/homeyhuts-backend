import { Module, forwardRef } from '@nestjs/common';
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
  PropertyManagingPriceDocument,
  PropertyManagingPriceSchema,
  PropertyMasterSettingsDocument,
  PropertyMastersSettingsSchema,
  PropertySchema,
  PropertySettingsDocument,
  PropertySettingsSchema,
  PropertyTypeDocument,
  PropertyTypeSchema,
  PropertyUniqueDocument,
  PropertyUniqueSchema,
  PropertyLikeDocument,
  PropertyLikeSchema,
  PropertyShareViewCountDocument,
  PropertyShareViewCountSchema,
  PropertyViewCountDocument,
  PropertyViewCountSchema,
  PropertyBookingLeadDocument,
  PropertyBookingLeadSchema,
  PropertyBlockHistoryDocument,
  PropertyBlockHistorySchema,
  PropertyCluster,
  PropertyClusterSchema,
  PropertyClusterMapping,
} from '@app/common';

//prettier-ignore
import { 
  PropertyMasterSettingsService
} from '../propertyMasterSettings/propertyMasterSettings.service';
import { PropertySettingsRepository } from '../propertySettings/propertySettings.repository';
//prettier-ignore
import { 
  PropertyMasterSettingsRepository
} from '../propertyMasterSettings/propertyMasterSettings.repository';
import { PropertyService } from '../property/property.service';
import { PropertyRepository } from '../property/property.repository';
import { PropertyModule } from '../property/property.module';

import { PropertySettingsService } from '../propertySettings/propertySettings.service';
import { PropertyBlockDateService } from '../propertyBlockDate/propertyBlockDate.service';
import { PropertyFilesService } from '../propertyFiles/propertyFiles.service';
import { PropertyAddressService } from '../propertyAddress/propertyAddress.service';
import { PropertyBlockDateRepository } from '../propertyBlockDate/propertyBlockDate.repository';
import { PropertyFilesRepository } from '../propertyFiles/propertyFiles.repository';
import { PropertyAddressRepository } from '../propertyAddress/propertyAddress.repository';

import { PropertyManagePriceService } from './propertyManagePrice.service';
import { PropertyManagePriceController } from './propertyManagePrice.controller';
import { PropertyManagePriceRespository } from './propertyManagePrice.repository';
import { PropertyTypeService } from '../propertyType/propertyType.service';
import { PropertyUniqueService } from '../propertyUnique/propertyUnique.service';
import { PropertyTypeRepository } from '../propertyType/propertyType.repository';
import { PropertyUniqueRepository } from '../propertyUnique/propertyUnique.repository';
import { PropertyAccommodationTypeService } from '../accommodationType/accommodationType.service';
import { PropertyLikeService } from '../propertyLike/propertyLike.service';
import { PropertyLikeRepository } from '../propertyLike/propertyLike.repositary';
//prettier-ignore
import { 
  PropertyAccommodationTypeRepository
 } from '../accommodationType/accommodationType.repository';
import { PropertyAmenitiesService } from '../propertyAmenities/propertyAmenities.service';
import { PropertyAmenitiesRepository } from '../propertyAmenities/propertyAmenities.repository';
import { AdminFeesAndTaxService } from '../adminFeesAndTax/adminFeesAndTax.service';
import { AdminFeesAndTaxRepository } from '../adminFeesAndTax/adminFeesAndTax.repository';
import { PropertyShareCountService } from '../propertyShareCount/propertyShareCount.service';
import { PropertyBookingLeadRepository } from '../propertyShareCount/propertyBookingLead.repositary';
import { PropertyShareViewCountRepository,  } from '../propertyShareCount/propertyShareCount.repositary';
import { PropertyViewCountService } from '../propertyViewCount/propertyViewCount.service';
import { PropertyViewCountRepository } from '../propertyViewCount/propertyViewCount.repository';
import { PropertyCopyService } from '../propertyCopy/propertyCopy.service';
import { PropertyCopyRepository } from '../propertyCopy/propertyCopy.repository';
import { ChatBotUserQueriesModule } from '../chatBotUserQueries/chatBotUserQueries.module';
import { PropertyBlockHistoryService } from '../propertyBlockHistory/propertyBlockHistory.service';
import { PropertyBlockHistoryRepository } from '../propertyBlockHistory/propertyBlockHistory.repository';
import { PropertyClusterModule } from '../propertyCluster/propertyCluster.module';
import { PropertyClusterService } from '../propertyCluster/propertyCluster.service';
import { PropertyClusterRepository } from '../propertyCluster/propertyCluster.repository';
import { PropertyClusterMappingService } from '../propertyClusterMapping/propertyClusterMapping.service';
import { PropertyClusterMappingRepository } from '../propertyClusterMapping/propertyClusterMapping.repository';
@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      {
        name: PropertyManagingPriceDocument.name,
        schema: PropertyManagingPriceSchema,
      },
    ]),
    DatabaseModule.forFeature([
      {
        name: PropertyDocument.name,
        schema: PropertySchema,
      },
    ]),
    DatabaseModule.forFeature([
      {
        name: PropertySettingsDocument.name,
        schema: PropertySettingsSchema,
      },
    ]),
    DatabaseModule.forFeature([
      {
        name: PropertyMasterSettingsDocument.name,
        schema: PropertyMastersSettingsSchema,
      },
    ]),
    DatabaseModule.forFeature([
      { name: PropertyBlockDateDocument.name, schema: PropertyBlockDateSchema },
    ]),
    DatabaseModule.forFeature([{ name: PropertyFilesDocument.name, schema: PropertyFilesSchema }]),
    DatabaseModule.forFeature([
      { name: PropertyAddressDocument.name, schema: PropertyAddressSchema },
    ]),
    DatabaseModule.forFeature([
      {
        name: PropertyTypeDocument.name,
        schema: PropertyTypeSchema,
      },
    ]),
    DatabaseModule.forFeature([
      {
        name: PropertyUniqueDocument.name,
        schema: PropertyUniqueSchema,
      },
    ]),
    DatabaseModule.forFeature([
      {
        name: AccommodationTypeDocument.name,
        schema: AccommodationTypeSchema,
      },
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
        name: PropertyLikeDocument.name,
        schema: PropertyLikeSchema,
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
      { name: PropertyClusterMapping.name, schema: PropertyClusterSchema },
    ]),
    DatabaseModule.forFeature([{ name: PropertyBookingLeadDocument.name, schema: PropertyBookingLeadSchema }]),
    ChatBotUserQueriesModule,
    forwardRef(() => PropertyModule),
  ],
  controllers: [PropertyManagePriceController],
  providers: [
    PropertyManagePriceService,
    PropertyManagePriceRespository,
    // PropertyService and PropertyRepository are provided by PropertyModule
    PropertySettingsService,
    PropertySettingsRepository,
    PropertyMasterSettingsService,
    PropertyMasterSettingsRepository,
    PropertyBlockDateService,
    PropertyBlockDateRepository,
    PropertyFilesService,
    PropertyFilesRepository,
    PropertyAddressService,
    PropertyAddressRepository,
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
    PropertyLikeService,
    PropertyLikeRepository,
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
  exports: [PropertyManagePriceService, PropertyManagePriceRespository],
})
export class PropertyManagePriceModule {}
