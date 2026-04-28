import { Module } from '@nestjs/common';
import {
  AUTH_SERVICE,
  BOOKING_SERVICE,
  DatabaseModule,
  HealthModule,
  LoggerModule,
  NOTIFICATIONS_SERVICE,
  SubscriptionDocument,
  SubscriptionSchema,
} from '@app/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import { ClientsModule, Transport } from '@nestjs/microservices';

import { RazorpayService } from '@app/common/razorpay/razorpay.service';

import { SentryModule, SentryGlobalFilter } from '@sentry/nestjs/setup';

import { SubscriptionCommissionService } from './subscriptionCommission/subscriptionCommission.service';
import { SubscriptionCommissionModule } from './subscriptionCommission/subscriptionCommission.module';
import { SubscriptionWebhookModule } from './subscriptionWebhook/subscriptionWebhook.module';
import { SubscriptionPaymentHistoryModule } from './subscriptionPaymentHistory/subscriptionPaymentHistory.module';
import { LmsService } from './lms.service';
import { LmsController } from './lms.controller';
import { envValidationSchema } from './schema/config.schema';
import { SessionModule } from './session/session.module';
import { ChapterModule } from './chapter/chapter.module';
import { LmsRespository } from './lms.repository';
import { AppointmentModule } from './appointment/appointment.module';
import { LmsPromocodeModule } from './lmsPromoCode/lmsPromoCode.module';
import { ExpertModule } from './expertContent/expertContent.module';

@Module({
  imports: [
    SentryModule.forRoot(),
    DatabaseModule,
    DatabaseModule.forFeature([{ name: SubscriptionDocument.name, schema: SubscriptionSchema }]),
    ConfigModule.forRoot({
      envFilePath: 'apps/lms/.env',
      isGlobal: true,
      validationSchema: envValidationSchema,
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
          name: BOOKING_SERVICE,
          useFactory: (configService: ConfigService) => ({
            transport: Transport.TCP,
            options: {
              host: configService.get('BOOKING_TCP_HOST'),
              port: configService.get('BOOKING_TCP_PORT'),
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
            },
          }),
          inject: [ConfigService],
        },
      ],
      isGlobal: true,
    }),
    HealthModule,
    LoggerModule,
    SessionModule,
    ChapterModule,
    AppointmentModule,
    SubscriptionCommissionModule,
    SubscriptionWebhookModule,
    SubscriptionPaymentHistoryModule,
    LmsPromocodeModule,
    ExpertModule,
  ],
  controllers: [LmsController],
  providers: [
    LmsService,
    LmsRespository,
    SubscriptionCommissionService,
    RazorpayService,
    {
      provide: APP_FILTER,
      useClass: SentryGlobalFilter,
    },
  ],
  exports: [LmsService, LmsRespository, SubscriptionCommissionService],
})
export class LmsModule {}
