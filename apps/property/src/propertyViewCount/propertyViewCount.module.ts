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
  PropertyLikeDocument,
  PropertyLikeSchema,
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
} from '@app/common';
import { Module, forwardRef } from '@nestjs/common';
import { PropertyAccommodationTypeService } from '../accommodationType/accommodationType.service';
import { PropertyRepository } from '../property/property.repository';
import { PropertyService } from '../property/property.service';
import { PropertyAddressRepository } from '../propertyAddress/propertyAddress.repository';
import { PropertyAddressService } from '../propertyAddress/propertyAddress.service';
import { PropertyAmenitiesService } from '../propertyAmenities/propertyAmenities.service';
import { PropertyBlockDateRepository } from '../propertyBlockDate/propertyBlockDate.repository';
import { PropertyBlockDateService } from '../propertyBlockDate/propertyBlockDate.service';
import { PropertyFilesRepository } from '../propertyFiles/propertyFiles.repository';
import { PropertyFilesService } from '../propertyFiles/propertyFiles.service';
import { PropertySettingsRepository } from '../propertySettings/propertySettings.repository';
import { PropertySettingsService } from '../propertySettings/propertySettings.service';
import { PropertyBookingLeadRepository } from '../propertyShareCount/propertyBookingLead.repositary';
import { PropertyTypeService } from '../propertyType/propertyType.service';
import { PropertyUniqueService } from '../propertyUnique/propertyUnique.service';
import { PropertyViewCountController } from './propertyViewCount.controller';
import { PropertyViewCountRepository } from './propertyViewCount.repository';
import { PropertyViewCountService } from './propertyViewCount.service';
//prettier-ignore
import { CompanyDocument, CompanySchema } from '@app/common/models/company.schema';
import { AdminFeesAndTaxService } from '../adminFeesAndTax/adminFeesAndTax.service';
import {
  PropertyMasterSettingsService
} from '../propertyMasterSettings/propertyMasterSettings.service';
import { PropertyTypeRepository } from '../propertyType/propertyType.repository';
import { PropertyUniqueRepository } from '../propertyUnique/propertyUnique.repository';
//prettier-ignore
import {
  PropertyAccommodationTypeRepository
} from '../accommodationType/accommodationType.repository';
import { PropertyAmenitiesRepository } from '../propertyAmenities/propertyAmenities.repository';
//prettier-ignore
import { AdminFeesAndTaxRepository } from '../adminFeesAndTax/adminFeesAndTax.repository';
import { ChatBotUserQueriesModule } from '../chatBotUserQueries/chatBotUserQueries.module';
import { PropertyBlockHistoryRepository } from '../propertyBlockHistory/propertyBlockHistory.repository';
import { PropertyBlockHistoryService } from '../propertyBlockHistory/propertyBlockHistory.service';
import { PropertyClusterRepository } from '../propertyCluster/propertyCluster.repository';
import { PropertyClusterService } from '../propertyCluster/propertyCluster.service';
import { PropertyClusterMappingRepository } from '../propertyClusterMapping/propertyClusterMapping.repository';
import { PropertyClusterMappingService } from '../propertyClusterMapping/propertyClusterMapping.service';
import { PropertyCopyRepository } from '../propertyCopy/propertyCopy.repository';
import { PropertyCopyService } from '../propertyCopy/propertyCopy.service';
import { PropertyLikeRepository } from '../propertyLike/propertyLike.repositary';
import { PropertyLikeService } from '../propertyLike/propertyLike.service';
import { PropertyManagePriceModule } from '../propertyManagePrice/propertyManagePrice.module';
import {
  PropertyMasterSettingsRepository
} from '../propertyMasterSettings/propertyMasterSettings.repository';
import { PropertyShareViewCountRepository } from '../propertyShareCount/propertyShareCount.repositary';
import { PropertyShareCountService } from '../propertyShareCount/propertyShareCount.service';
import { PropertyModule } from '../property/property.module';
@Module({
  imports: [
    DatabaseModule,
    forwardRef(() => PropertyModule),
    DatabaseModule.forFeature([
      { name: PropertyViewCountDocument.name, schema: PropertyViewCountSchema },
    ]),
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
        name: PropertyBlockDateDocument.name,
        schema: PropertyBlockDateSchema,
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
      { name: PropertyBlockHistoryDocument.name, schema: PropertyBlockHistorySchema },
    ]),
    DatabaseModule.forFeature([{ name: PropertyCluster.name, schema: PropertyClusterSchema }]),
    DatabaseModule.forFeature([
      { name: PropertyClusterMapping.name, schema: PropertyClusterMappingSchema },
    ]),
    DatabaseModule.forFeature([{ name: PropertyBookingLeadDocument.name, schema: PropertyBookingLeadSchema }]),
    ChatBotUserQueriesModule,
    PropertyManagePriceModule,
  ],
  controllers: [PropertyViewCountController],
  providers: [
    PropertyViewCountService,
    PropertyViewCountRepository,
    // PropertyService and PropertyRepository are provided by PropertyModule
    PropertySettingsService,
    PropertySettingsRepository,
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
    PropertyMasterSettingsService,
    PropertyMasterSettingsRepository,
    AdminFeesAndTaxService,
    AdminFeesAndTaxRepository,
    PropertyLikeService,
    PropertyLikeRepository,
    PropertyShareCountService,
    PropertyShareViewCountRepository,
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
})
export class PropertyViewCountModule { }
