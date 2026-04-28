import {
  LoggerModule,
  HealthModule,
  PROPERTY_SERVICE,
  AUTH_SERVICE,
  CommonModule,
  BOOKING_SERVICE,
} from '@app/common';
import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';

import { SentryModule, SentryGlobalFilter } from '@sentry/nestjs/setup';

import { envValidationSchema } from './schema/config.schema';
import { ChannelManagerService } from './channelManager.service';
import { ChannelManagerController } from './channelManager.controller';
import { ChannexSDKService } from './channelManagerXSDK.service';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { WebHookModule } from './webHook/webHook.module';
// Queue logic removed - using direct SDK calls
// import { ChannexQueueModule } from './channexQueue/channexQueue.module';
// import { ChannexQueueWorker } from './channexQueue/channexQueue.worker';

@Module({
  imports: [
    SentryModule.forRoot(),
    LoggerModule,
    CommonModule,
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 1000,
      },
    ]),
    ConfigModule.forRoot({
      envFilePath: 'apps/channelManagerX/.env',
      isGlobal: true,
      validationSchema: envValidationSchema,
    }),
    ClientsModule.registerAsync({
      clients: [
        {
          name: PROPERTY_SERVICE,
          useFactory: (configService: ConfigService) => ({
            transport: Transport.TCP,
            options: {
              host: configService.get('PROPERTY_TCP_HOST'),
              port: configService.get('PROPERTY_TCP_PORT'),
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

      ],
      isGlobal: true,
    }),
    HealthModule,
    WebHookModule,
    // Queue logic removed - using direct SDK calls
    // ChannexQueueModule,
  ],
  controllers: [ChannelManagerController],
  providers: [
    ChannelManagerService,
    ChannexSDKService,
    // Queue logic removed - using direct SDK calls
    // ChannexQueueWorker,
    {
      provide: APP_FILTER,
      useClass: SentryGlobalFilter,
    },
  ],
  exports: [ChannelManagerService, ChannexSDKService],
})
export class ChannelManagerXModule { }
