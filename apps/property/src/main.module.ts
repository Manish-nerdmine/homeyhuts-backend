import { Module } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';

import {
  AUTH_SERVICE,
  BOOKING_SERVICE,
  CHANNEL_MANAGER_SERVICE_X,
  DatabaseModule,
  HealthModule,
  HOST_IT_YOURSELF,
  LoggerModule,
  NOTIFICATIONS_SERVICE,
  TRAVEL_AGENT_SERVICE,
} from '@app/common';
import { CacheModule } from '@nestjs/cache-manager';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { redisStore } from 'cache-manager-redis-yet';
import { RedisClientOptions } from 'redis';

import { SentryGlobalFilter, SentryModule } from '@sentry/nestjs/setup';

import {
  PropertyAddressDocument,
  PropertyAddressSchema,
  PropertyAmenitiesAndTypeDocument,
  PropertyAmenitiesAndTypeSchema,
  PropertyAmenitiesTypeDocument,
  PropertyAmenitiesTypeSchema,
  PropertyBlockDateDocument,
  PropertyBlockDateSchema,
  PropertyCluster,
  PropertyClusterMapping,
  PropertyClusterMappingSchema,
  PropertyClusterSchema,
  PropertyFilesDocument,
  PropertyFilesSchema,
  PropertyManagingPriceDocument,
  PropertyManagingPriceSchema,
} from '@app/common/models';

import {
  PropertyBlockHistoryDocument,
  PropertyBlockHistorySchema,
} from '@app/common/models/propertyBlockHistory.schema';
import { PropertyAccommodationTypeModule } from './accommodationType/accommodationType.module';
import { AdminFeesAndTaxModule } from './adminFeesAndTax/adminFeesAndTax.module';
import { PropertyModule } from './property/property.module';
import { PropertyAddressModule } from './propertyAddress/propertyAddress.module';
import { PropertyAmenitiesModule } from './propertyAmenities/propertyAmenities.module';
import { PropertyBlockDateModule } from './propertyBlockDate/propertyBlockDate.module';
import { PropertyCalenderSyncModule } from './propertyCalenderSync/propertyCalenderSync.module';
import { PropertyCategoryModule } from './propertyCategory/propertyCategory.module';
import { PropertyClusterModule } from './propertyCluster/propertyCluster.module';
import { PropertyClusterMappingModule } from './propertyClusterMapping/propertyClusterMapping.module';
import { PropertyExperienceModule } from './propertyExperience/propertyExperience.module';
import { PropertyFilesModule } from './propertyFiles/propertyFiles.module';
import { PropertyManagePriceModule } from './propertyManagePrice/propertyManagePrice.module';
import { PropertyRequestInfoModule } from './propertyRequestInfo/propertyRequestInfo.module';
import { PropertySearchModule } from './propertySearch/propertySearch.module';
import { PropertySearchModuleV3 } from './propertySearchV3/propertySearch.module';
import { PropertySettingsModule } from './propertySettings/propertySettings.module';
import { PropertyTypeModule } from './propertyType/propertyType.module';
import { PropertyUniqueModule } from './propertyUnique/propertyUnique.module';
import { PropertyUserAgrement } from './propertyUserAgrement/propertyUserAgrement.module';
import { PropertyViewCountModule } from './propertyViewCount/propertyViewCount.module';
import { envValidationSchema } from './schema/config.schema';
import { TripRatingModule } from './trip-rating/trip-rating.module';
import { RecentSearchModule } from './recentSearch/recentSearch.module';
import { PropertySeoModule } from './propertySeo/propertySeo.module';

@Module({
  imports: [
    EventEmitterModule.forRoot(),
    SentryModule.forRoot(),
    DatabaseModule,
    DatabaseModule.forFeature([
      { name: PropertyAddressDocument.name, schema: PropertyAddressSchema },
    ]),
    DatabaseModule.forFeature([
      { name: PropertyBlockDateDocument.name, schema: PropertyBlockDateSchema },
    ]),
    DatabaseModule.forFeature([
      { name: PropertyBlockHistoryDocument.name, schema: PropertyBlockHistorySchema },
    ]),
    DatabaseModule.forFeature([{ name: PropertyFilesDocument.name, schema: PropertyFilesSchema }]),
    DatabaseModule.forFeature([
      { name: PropertyManagingPriceDocument.name, schema: PropertyManagingPriceSchema },
    ]),
    DatabaseModule.forFeature([
      { name: PropertyAmenitiesTypeDocument.name, schema: PropertyAmenitiesTypeSchema },
    ]),
    DatabaseModule.forFeature([
      { name: PropertyAmenitiesAndTypeDocument.name, schema: PropertyAmenitiesAndTypeSchema },
    ]),
    DatabaseModule.forFeature([{ name: PropertyCluster.name, schema: PropertyClusterSchema }]),
    DatabaseModule.forFeature([
      { name: PropertyClusterMapping.name, schema: PropertyClusterMappingSchema },
    ]),
    LoggerModule,
    ConfigModule.forRoot({
      envFilePath: 'apps/property/.env',
      isGlobal: true,
      validationSchema: envValidationSchema,
    }),
    CacheModule.register<RedisClientOptions>({
      isGlobal: true,
      store: redisStore,
      url: process.env.REDIS_URI,
    }),
    ClientsModule.registerAsync({
      clients: [
        {
          name: AUTH_SERVICE,
          useFactory: (configService: ConfigService) => ({
            transport: Transport.TCP,
            options: {
              host: configService.get('AUTH_TCP_HOST'),
              port: configService.get('AUTH_TCP_PORT'),
              retryAttempts: 2,
              retryDelay: 1000,
            },
          }),
          inject: [ConfigService],
        },

        {
          name: NOTIFICATIONS_SERVICE,

          useFactory: (configService: ConfigService) => ({
            transport: Transport.TCP,

            options: {
              host: configService.get('NOTIFICATION_TCP_HOST'),

              port: configService.get('NOTIFICATION_TCP_PORT'),
              retryAttempts: 2,
              retryDelay: 1000,
            },
          }),

          inject: [ConfigService],
        },
        {
          name: BOOKING_SERVICE,

          useFactory: (configService: ConfigService) => ({
            transport: Transport.TCP,

            options: {
              host: configService.get('BOOKING_TCP_HOST'),

              port: configService.get('BOOKING_TCP_PORT'),
              retryAttempts: 2,
              retryDelay: 1000,
            },
          }),

          inject: [ConfigService],
        },
        {
          name: TRAVEL_AGENT_SERVICE,
          useFactory: (configService: ConfigService) => ({
            transport: Transport.TCP,
            options: {
              host: configService.get('TRAVEL_AGENT_TCP_HOST'),
              port: configService.get('TRAVEL_AGENT_TCP_PORT'),
              retryAttempts: 2,
              retryDelay: 1000,
            },
          }),
          inject: [ConfigService],
        },
        {
          name: CHANNEL_MANAGER_SERVICE_X,
          useFactory: (configService: ConfigService) => ({
            transport: Transport.TCP,
            options: {
              host: configService.get('CHANNEL_MANAGER_X_TCP_HOST'),
              port: configService.get('CHANNEL_MANAGER_X_TCP_PORT'),
              retryAttempts: 2,
              retryDelay: 1000,
            },
          }),
          inject: [ConfigService],
        },
        {
          name: HOST_IT_YOURSELF,
          useFactory: (configService: ConfigService) => ({
            transport: Transport.TCP,
            options: {
              host: configService.get('HOST_IT_YOURSELF_HOST'),
              port: configService.get('HOST_IT_YOURSELF_PORT'),
              retryAttempts: 2,
              retryDelay: 1000,
            },
          }),
          inject: [ConfigService],
        },
      ],
      isGlobal: true,
    }),
    HealthModule,
    PropertyModule,
    PropertyTypeModule,
    PropertyAccommodationTypeModule,
    PropertyAmenitiesModule,
    PropertyUniqueModule,
    PropertySettingsModule,
    PropertyAddressModule,
    PropertyBlockDateModule,
    PropertyManagePriceModule,
    PropertyFilesModule,
    PropertyRequestInfoModule,
    PropertySearchModule,
    PropertySearchModuleV3,
    AdminFeesAndTaxModule,
    PropertyViewCountModule,
    PropertyUserAgrement,
    PropertyExperienceModule,
    PropertyCategoryModule,
    PropertyCalenderSyncModule,
    PropertyClusterModule,
    PropertyClusterMappingModule,
    TripRatingModule,
    PropertySeoModule,
    RecentSearchModule
  ],
  providers: [
    {
      provide: APP_FILTER,
      useClass: SentryGlobalFilter,
    },
  ],
})
export class MainModule { }
