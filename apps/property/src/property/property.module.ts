import { Module, forwardRef } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import {
  DatabaseModule,
  FeesAndTaxDocument,
  FeesAndTaxSchema,
  PropertyAmenitiesAndTypeDocument,
  PropertyAmenitiesAndTypeSchema,
  PropertyAmenitiesDocument,
  PropertyAmenitiesSchema,
  PropertyBlockDateDocument,
  PropertyBlockDateSchema,
  PropertyDocument,
  PropertyFilesDocument,
  PropertyFilesSchema,
  PropertySchema,
  PropertySettingsDocument,
  PropertySettingsSchema,
  PropertyTypeDocument,
  PropertyTypeSchema,
  PropertyUniqueDocument,
  PropertyUniqueSchema,
  PropertyViewCountDocument,
  PropertyViewCountSchema,
  PropertyShareViewCountDocument,
  PropertyShareViewCountSchema,
  PropertyBlockHistoryDocument,
  PropertyBlockHistorySchema,
  PropertyCluster,
  PropertyClusterSchema,
  PropertyClusterMapping,
  PropertyClusterMappingSchema,
  PropertyActivityLogDocument,
  PropertyActivityLogSchema,
} from '@app/common';
import { PropertyRepository } from './property.repository';
import { PropertyService } from './property.service';
import { PropertyController } from './property.controller';
import { PropertySettingsModule } from '../propertySettings/propertySettings.module';
import { PropertyAddressModule } from '../propertyAddress/propertyAddress.module';
import { CompanyModule } from 'apps/auth/src/company/company.module';
import { PropertyFilesService } from '../propertyFiles/propertyFiles.service';
import { PropertyFilesModule } from '../propertyFiles/propertyFiles.module';
import { PropertyFilesRepository } from '../propertyFiles/propertyFiles.repository';
import { PropertyViewCountModule } from '../propertyViewCount/propertyViewCount.module';
//prettier-ignore
import {
  PropertyMasterSettingsModule
} from '../propertyMasterSettings/propertyMasterSettings.module';
import { PropertyBlockDateService } from '../propertyBlockDate/propertyBlockDate.service';
import { PropertyBlockDateRepository } from '../propertyBlockDate/propertyBlockDate.repository';
import { PropertyTypeRepository } from '../propertyType/propertyType.repository';
import { PropertyTypeService } from '../propertyType/propertyType.service';
import { PropertyUniqueService } from '../propertyUnique/propertyUnique.service';
import { PropertyUniqueRepository } from '../propertyUnique/propertyUnique.repository';
import { PropertyAccommodationTypeModule } from '../accommodationType/accommodationType.module';
import { PropertyAmenitiesService } from '../propertyAmenities/propertyAmenities.service';
import { PropertyAmenitiesRepository } from '../propertyAmenities/propertyAmenities.repository';
import { AdminFeesAndTaxModule } from '../adminFeesAndTax/adminFeesAndTax.module';
import { AdminFeesAndTaxService } from '../adminFeesAndTax/adminFeesAndTax.service';
import { AdminFeesAndTaxRepository } from '../adminFeesAndTax/adminFeesAndTax.repository';
import { PropertyLikeModule } from '../propertyLike/propertyLike.module';
import { PropertyLikeService } from '../propertyLike/propertyLike.service';
import { PropertyShareCountService } from '../propertyShareCount/propertyShareCount.service';
import { PropertyShareCountViewModule } from '../propertyShareCount/propertyShareCount.module';
import { PropertyViewCountService } from '../propertyViewCount/propertyViewCount.service';
import { PropertyViewCountRepository } from '../propertyViewCount/propertyViewCount.repository';
import { PropertyCopyModule } from '../propertyCopy/propertyCopy.module';
import { PropertyCopyService } from '../propertyCopy/propertyCopy.service';
import { PropertyCopyRepository } from '../propertyCopy/propertyCopy.repository';
import { ChatBotUserQueriesModule } from '../chatBotUserQueries/chatBotUserQueries.module';
import { PropertyManagePriceModule } from '../propertyManagePrice/propertyManagePrice.module';
import { PropertyBlockHistoryService } from '../propertyBlockHistory/propertyBlockHistory.service';
import { PropertyBlockHistoryRepository } from '../propertyBlockHistory/propertyBlockHistory.repository';
import { PropertyClusterService } from '../propertyCluster/propertyCluster.service';
import { PropertyClusterModule } from '../propertyCluster/propertyCluster.module';
import { PropertyClusterRepository } from '../propertyCluster/propertyCluster.repository';
import { PropertyClusterMappingService } from '../propertyClusterMapping/propertyClusterMapping.service';
import { PropertyClusterMappingRepository } from '../propertyClusterMapping/propertyClusterMapping.repository';
import { TripRatingModule } from '../trip-rating/trip-rating.module';
import { TripRatingService } from '../trip-rating/trip-rating.service';
import { PropertyActivityListener } from './propertyActivity.listener';
import { PropertySeoModule } from '../propertySeo/propertySeo.module';
import { PropertySeoService } from '../propertySeo/propertySeo.service';

@Module({
  imports: [
    EventEmitterModule,
    DatabaseModule,
    DatabaseModule.forFeature([{ name: PropertyDocument.name, schema: PropertySchema }]),
    DatabaseModule.forFeature([
      {
        name: PropertyFilesDocument.name,
        schema: PropertyFilesSchema,
      },
    ]),
    DatabaseModule.forFeature([
      { name: PropertySettingsDocument.name, schema: PropertySettingsSchema },
    ]),
    DatabaseModule.forFeature([
      { name: PropertyBlockDateDocument.name, schema: PropertyBlockDateSchema },
    ]),
    DatabaseModule.forFeature([{ name: PropertyTypeDocument.name, schema: PropertyTypeSchema }]),
    DatabaseModule.forFeature([
      { name: PropertyUniqueDocument.name, schema: PropertyUniqueSchema },
    ]),
    DatabaseModule.forFeature([
      {
        name: PropertyAmenitiesDocument.name,
        schema: PropertyAmenitiesSchema,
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
        name: PropertyViewCountDocument.name,
        schema: PropertyViewCountSchema,
      },
    ]),
    DatabaseModule.forFeature([
      {
        name: PropertyShareViewCountDocument.name,
        schema: PropertyShareViewCountSchema,
      },
    ]),
    DatabaseModule.forFeature([
      { name: PropertyBlockHistoryDocument.name, schema: PropertyBlockHistorySchema },
    ]),
    DatabaseModule.forFeature([
      { name: PropertyActivityLogDocument.name, schema: PropertyActivityLogSchema },
    ]),
    DatabaseModule.forFeature([{ name: PropertyCluster.name, schema: PropertyClusterSchema }]),
    DatabaseModule.forFeature([
      { name: PropertyClusterMapping.name, schema: PropertyClusterMappingSchema },
    ]),
    PropertySettingsModule,
    forwardRef(() => PropertyFilesModule),
    forwardRef(() => PropertyClusterModule),
    PropertyLikeModule,
    PropertyAddressModule,
    PropertyShareCountViewModule,
    PropertyMasterSettingsModule,
    AdminFeesAndTaxModule,
    CompanyModule,
    PropertyAccommodationTypeModule,
    PropertyViewCountModule,
    PropertyCopyModule,
    ChatBotUserQueriesModule,
    PropertyManagePriceModule,
    TripRatingModule,
    PropertySeoModule,
  ],
  controllers: [PropertyController],
  providers: [
    PropertyService,
    PropertyRepository,
    PropertyFilesService,
    PropertyFilesRepository,
    PropertyBlockDateService,
    PropertyBlockDateRepository,
    PropertyTypeService,
    PropertyTypeRepository,
    PropertyUniqueService,
    PropertyUniqueRepository,
    PropertyAmenitiesService,
    PropertyAmenitiesRepository,
    AdminFeesAndTaxService,
    AdminFeesAndTaxRepository,
    PropertyLikeService,
    PropertyShareCountService,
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
    PropertyActivityListener,
    // TripRatingServicesss
  ],
  exports: [PropertyService, PropertyRepository, PropertyLikeService, TripRatingModule],
})
export class PropertyModule { }
