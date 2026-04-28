import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ClientsModule, Transport } from '@nestjs/microservices';

import { LoggerModule, HealthModule, DatabaseModule, AUTH_SERVICE, LMS_SERVICE } from '@app/common';
import { CacheModule } from '@nestjs/cache-manager';
import { RedisClientOptions } from 'redis';
import { redisStore } from 'cache-manager-redis-yet';
import { SentryModule, SentryGlobalFilter } from '@sentry/nestjs/setup';

import { envValidationSchema } from './schema/config.schema';
import { HomePageContent } from './homepage/homePage.module';
import { ArticleType } from './articleType/articleType.module';
import { WhatappContentModels } from './whatapp/whatapp.module';
import { ArticleContent } from './article/article.module';
import { VideosType } from './videoType/videoType.module';
import { Videos } from './videos/video.module';
import { UserAgreement } from './userAgreement/userAgreement.module';
import { UserAcceptedAgreement } from './userAccepted/userAcceptedAgreement.module';
import { ContactModule } from './contact/contact.module';

@Module({
  imports: [
    SentryModule.forRoot(),
    DatabaseModule,
    LoggerModule,
    ConfigModule.forRoot({
      envFilePath: 'apps/cms/.env',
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
            },
          }),
          inject: [ConfigService],
        },
        {
          name: LMS_SERVICE,
          useFactory: (configService: ConfigService) => ({
            transport: Transport.TCP,
            options: {
              host: configService.get('LMS_TCP_HOST'),
              port: configService.get('LMS_TCP_PORT'),
            },
          }),
          inject: [ConfigService],
        },
      ],
      isGlobal: true,
    }),
    HealthModule,
    HomePageContent,
    ArticleType,
    ArticleContent,
    VideosType,
    Videos,
    UserAgreement,
    UserAcceptedAgreement,
    WhatappContentModels,
    ContactModule,
  ],
  providers: [
    {
      provide: APP_FILTER,
      useClass: SentryGlobalFilter,
    },
  ],
})
export class ContentManagementModule {}
