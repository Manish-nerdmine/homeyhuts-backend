import { LoggerModule, CommonModule, AUTH_SERVICE, NOTIFICATIONS_SERVICE, PROPERTY_SERVICE, BOOKING_SERVICE, HealthModule } from '@app/common';
import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ClientsModule, Transport } from '@nestjs/microservices';

import { envValidationSchema } from './schema/config.schema';

import { RazorpayService } from '@app/common/razorpay/razorpay.service';

import { SentryModule, SentryGlobalFilter } from '@sentry/nestjs/setup';

import { HostItYourselfAdminController } from './hostItYourself.admin.controller';
import { HostItYourselfAdminService } from './hostItYourself.admin.service';
import { HostItYourselfUserController } from './hostItYourself.user.controller';
import { HostItYourselfUserService } from './hostItYourself.user.service';
import { HostItYourselfWebhookController } from './hostItYourself.webhook.controller';
import { HostItYourselfWebhookService } from './hostItYourself.webhook.service';
import { HostItYourselfRecurringService } from './hostItYourself.recurring.service';

@Module({
  imports: [
    SentryModule.forRoot(),
    CommonModule,
    ConfigModule.forRoot({
      envFilePath: 'apps/hostItYourself/.env',
      isGlobal: true,
      validationSchema: envValidationSchema,
    }),
    LoggerModule,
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
      ],
      isGlobal: true,
    }),
    HealthModule,
  ],
  controllers: [
    HostItYourselfUserController,
    HostItYourselfAdminController,
    HostItYourselfWebhookController,
  ],
  providers: [
    {
      provide: APP_FILTER,
      useClass: SentryGlobalFilter,
    },
    HostItYourselfUserService,
    HostItYourselfAdminService,
    HostItYourselfWebhookService,
    HostItYourselfRecurringService,
    RazorpayService,
  ],
})
export class HostItYourselfModule {}
