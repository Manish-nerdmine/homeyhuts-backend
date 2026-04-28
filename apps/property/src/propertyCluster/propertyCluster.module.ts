import { forwardRef, Module } from '@nestjs/common';
import { PropertyClusterService } from './propertyCluster.service';
import { PropertyClusterController } from './propertyCluster.controller';
import {
  ChatBotUserQueriesDocument,
  ChatBotUserQueriesSchema,
  DatabaseModule,
  FeesAndTaxDocument,
  FeesAndTaxSchema,
  PropertyBlockDateDocument,
  PropertyBlockDateSchema,
  PropertyCluster,
  PropertyClusterMapping,
  PropertyClusterMappingSchema,
  PropertyClusterSchema,
  PropertyDocument,
  PropertyFilesDocument,
  PropertyFilesSchema,
  PropertyManagingPriceDocument,
  PropertyManagingPriceSchema,
  PropertySchema,
  PropertySettingsDocument,
  PropertySettingsSchema,
  PropertyShareViewCountDocument,
  PropertyShareViewCountSchema,
  PropertyViewCountDocument,
  PropertyViewCountSchema,
  PropertyActivityLogDocument,
  PropertyActivityLogSchema,
} from '@app/common';
import { PropertyClusterRepository } from './propertyCluster.repository';
import { PropertyClusterMappingService } from '../propertyClusterMapping/propertyClusterMapping.service';
import { PropertyService } from '../property/property.service';
import { PropertyClusterMappingModule } from '../propertyClusterMapping/propertyClusterMapping.module';
import { PropertyModule } from '../property/property.module';
import { PropertyFilesService } from '../propertyFiles/propertyFiles.service';
import { PropertySettingsService } from '../propertySettings/propertySettings.service';
import { PropertyBlockDateService } from '../propertyBlockDate/propertyBlockDate.service';
import { PropertyAddressService } from '../propertyAddress/propertyAddress.service';
import { PropertyTypeService } from '../propertyType/propertyType.service';
import { PropertyUniqueService } from '../propertyUnique/propertyUnique.service';
import { PropertyAccommodationTypeService } from '../accommodationType/accommodationType.service';
import { PropertyAmenitiesService } from '../propertyAmenities/propertyAmenities.service';
import { PropertyMasterSettingsService } from '../propertyMasterSettings/propertyMasterSettings.service';
import { AdminFeesAndTaxService } from '../adminFeesAndTax/adminFeesAndTax.service';
import { PropertyShareCountService } from '../propertyShareCount/propertyShareCount.service';
import { PropertyViewCountService } from '../propertyViewCount/propertyViewCount.service';
import { PropertyCopyService } from '../propertyCopy/propertyCopy.service';
import { ChatBotUserQueriesService } from '../chatBotUserQueries/chatBotUserQueries.service';
import { PropertyManagePriceService } from '../propertyManagePrice/propertyManagePrice.service';
import { PropertyFilesRepository } from '../propertyFiles/propertyFiles.repository';
import { PropertySettingsRepository } from '../propertySettings/propertySettings.repository';
import { PropertyBlockDateRepository } from '../propertyBlockDate/propertyBlockDate.repository';
import { PropertyAddressRepository } from '../propertyAddress/propertyAddress.repository';
import { PropertyTypeRepository } from '../propertyType/propertyType.repository';
import { PropertyUniqueRepository } from '../propertyUnique/propertyUnique.repository';
import { PropertyAccommodationTypeRepository } from '../accommodationType/accommodationType.repository';
import { PropertyBlockDateModule } from '../propertyBlockDate/propertyBlockDate.module';
import { PropertyAddressModule } from '../propertyAddress/propertyAddress.module';
import { PropertyTypeModule } from '../propertyType/propertyType.module';
import { PropertyUniqueModule } from '../propertyUnique/propertyUnique.module';
import { PropertyAccommodationTypeModule } from '../accommodationType/accommodationType.module';
import { PropertyAmenitiesModule } from '../propertyAmenities/propertyAmenities.module';
import { PropertyMasterSettingsModule } from '../propertyMasterSettings/propertyMasterSettings.module';
import { AdminFeesAndTaxModule } from '../adminFeesAndTax/adminFeesAndTax.module';
import { PropertyShareCountViewModule } from '../propertyShareCount/propertyShareCount.module';
import { PropertyViewCountModule } from '../propertyViewCount/propertyViewCount.module';
import { AdminFeesAndTaxRepository } from '../adminFeesAndTax/adminFeesAndTax.repository';
import { PropertyViewCountRepository } from '../propertyViewCount/propertyViewCount.repository';
import { PropertyCopyRepository } from '../propertyCopy/propertyCopy.repository';
import { ChatBotUserQueriesRepository } from '../chatBotUserQueries/chatBotUserQueries.repository';
import { PropertyManagePriceRespository } from '../propertyManagePrice/propertyManagePrice.repository';
import { PropertyFilesModule } from '../propertyFiles/propertyFiles.module';
import { ChatBotUserQueriesModule } from '../chatBotUserQueries/chatBotUserQueries.module';
import { PropertyManagePriceModule } from '../propertyManagePrice/propertyManagePrice.module';
import { PropertyClusterMappingRepository } from '../propertyClusterMapping/propertyClusterMapping.repository';
import { PropertySeoModule } from '../propertySeo/propertySeo.module';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([{ name: PropertyCluster.name, schema: PropertyClusterSchema }]),
    DatabaseModule.forFeature([{ name: PropertyFilesDocument.name, schema: PropertyFilesSchema }]),
    DatabaseModule.forFeature([
      { name: PropertySettingsDocument.name, schema: PropertySettingsSchema },
    ]),
    DatabaseModule.forFeature([
      { name: PropertyBlockDateDocument.name, schema: PropertyBlockDateSchema },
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
    DatabaseModule.forFeature([
      {
        name: PropertyDocument.name,
        schema: PropertySchema,
      },
    ]),
    DatabaseModule.forFeature([
      {
        name: ChatBotUserQueriesDocument.name,
        schema: ChatBotUserQueriesSchema,
      },
    ]),
    DatabaseModule.forFeature([
      {
        name: PropertyManagingPriceDocument.name,
        schema: PropertyManagingPriceSchema,
      },
    ]),
    forwardRef(() => PropertyModule),
    forwardRef(() => PropertyClusterMappingModule),
    PropertyManagePriceModule,
    ChatBotUserQueriesModule,
    PropertyBlockDateModule,
    PropertyAddressModule,
    PropertyTypeModule,
    PropertyUniqueModule,
    PropertyAccommodationTypeModule,
    PropertyAmenitiesModule,
    PropertyMasterSettingsModule,
    AdminFeesAndTaxModule,
    PropertyShareCountViewModule,
    PropertyViewCountModule,
    PropertyViewCountModule,
    PropertyFilesModule,
    PropertySeoModule,
    DatabaseModule.forFeature([
      { name: PropertyActivityLogDocument.name, schema: PropertyActivityLogSchema },
    ]),
  ],
  controllers: [PropertyClusterController],
  providers: [
    PropertyClusterService,
    PropertyClusterRepository,
    PropertyService,
    PropertyFilesService,
    PropertySettingsService,
    AdminFeesAndTaxService,
    PropertyViewCountService,
    PropertyCopyService,
    ChatBotUserQueriesService,
    PropertyManagePriceService,
    PropertyFilesRepository,
    PropertySettingsRepository,
    PropertyBlockDateRepository,
    AdminFeesAndTaxRepository,
    PropertyViewCountRepository,
    PropertyCopyRepository,
    ChatBotUserQueriesRepository,
    PropertyManagePriceRespository,
    PropertyClusterMappingService,
    // PropertyClusterMappingRepository,
  ],
  exports: [
    PropertyClusterService,
    PropertyClusterRepository,
    PropertyService,
    PropertyFilesService,
    PropertySettingsService,
    AdminFeesAndTaxService,
    PropertyViewCountService,
    PropertyCopyService,
    ChatBotUserQueriesService,
    PropertyManagePriceService,
    PropertyFilesRepository,
    PropertySettingsRepository,
    PropertyBlockDateRepository,
    AdminFeesAndTaxRepository,
    PropertyViewCountRepository,
    PropertyCopyRepository,
    ChatBotUserQueriesRepository,
    PropertyManagePriceRespository,
  ],
})
export class PropertyClusterModule { }
