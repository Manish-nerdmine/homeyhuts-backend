import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { APP_FILTER } from '@nestjs/core';

import { CacheModule } from '@nestjs/cache-manager';
import { RedisClientOptions } from 'redis';
import { redisStore } from 'cache-manager-redis-yet';
import { getModelToken } from '@nestjs/mongoose';
import { SentryModule, SentryGlobalFilter } from '@sentry/nestjs/setup';
import {
  LoggerModule,
  HealthModule,
  NOTIFICATIONS_SERVICE,
  AUTH_SERVICE,
  DatabaseModule,
  PROPERTY_SERVICE,
  SECHEDULE_SERVICE,
  TRAVEL_AGENT_SERVICE,
  CHANNEL_MANAGER_SERVICE_X,
  DirectOfflineBookingRepository,
  DirectOfflineBooking,
  DirectOfflineBookingSchema,
  HOST_IT_YOURSELF,
  BookingActivityLogSchema,
  BookingActivityLogDocument,
  MutexModule,
} from '@app/common';
import { BookingDocument, BookingSchema } from '@app/common/models/booking.schema';
import { BookingService } from './booking.service';
import { BookingController } from './booking.controller';
import { BookingRespository } from './booking.repository';
import { envValidationSchema } from './schema/config.schema';
import { PromocodeModule } from './promocode/promocode.module';
import { RatingModule } from './tripHighlighlight/tripHighlighlight.module';
import { BookingCommissionModule } from './bookingCommission/bookingCommission.module';
import { BookingCommissionService } from './bookingCommission/bookingCommission.service';
import { WebHookModule } from './webHook/webHook.module';
import { CommissionModule } from './commission/commission.module';
import { BookingPaymentTimelineModule } from './bookingPaymentTimeline/paymentTimeline.module';
import { CommissionService } from './commission/commission.service';
import { PromocodeService } from './promocode/promocode.service';
import { BookingRefundService } from './bookingRefund/bookingRefund.service';
import { BookingRefundModule } from './bookingRefund/bookingRefund.module';
import { RazorpayModule } from '@app/common/razorpay/razorpay.module';
import { RazorpayService } from '@app/common/razorpay/razorpay.service';
import { BookingPaymentLinkModule } from './bookingPaymentLink/bookingPaymentLink.module';
import { BookingOtherOTAService } from './bookingOtherOTA/bookingOtherOTAservice';
import { BookingOtherOTAModule } from './bookingOtherOTA/bookingOtherOTA.module';
import { BookingActivityLogModule } from './bookingActivityLog/bookingActivityLog.module';
import { DbLogModule } from './dbLog/dbLog.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { BookingAlertModule } from './bookingAlert/bookingAlert.module';

@Module({
  imports: [
    SentryModule.forRoot(),
    DatabaseModule,
    DatabaseModule.forFeature([{ name: BookingDocument.name, schema: BookingSchema },
    ]),
    DatabaseModule.forFeature([{ name: DirectOfflineBooking.name, schema: DirectOfflineBookingSchema }], 'booking'),
    DatabaseModule.forFeature([{ name: BookingActivityLogDocument.name, schema: BookingActivityLogSchema }], 'booking'),
    LoggerModule,
    PromocodeModule,
    RatingModule,
    ConfigModule.forRoot({
      envFilePath: 'apps/booking/.env',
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
          name: SECHEDULE_SERVICE,
          useFactory: (configService: ConfigService) => ({
            transport: Transport.TCP,
            options: {
              host: configService.get('SCHEDULE_TCP_HOST'),
              port: configService.get('SCHEDULE_TCP_PORT'),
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
              host: configService.get('HOST_IT_YOURSELF_TCP_HOST'),
              port: configService.get('HOST_IT_YOURSELF_TCP_PORT'),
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
      ],
      isGlobal: true,
    }),
    HealthModule,
    RazorpayModule,
    CommissionModule,
    BookingCommissionModule,
    BookingOtherOTAModule,
    WebHookModule,
    BookingPaymentTimelineModule,
    PromocodeModule,
    RatingModule,
    BookingRefundModule,
    BookingPaymentLinkModule,
    BookingActivityLogModule,
    DbLogModule,
    MutexModule,
    AnalyticsModule,
    BookingAlertModule,
  ],
  controllers: [BookingController],
  providers: [
    {
      provide: APP_FILTER,
      useClass: SentryGlobalFilter,
    },
    BookingService,
    BookingRespository,
    RazorpayService,
    BookingCommissionService,
    BookingOtherOTAService,
    CommissionService,
    PromocodeService,
    BookingRefundService,
    {
      provide: 'DirectOfflineBookingRepositories',
      useFactory: (directOfflineBookingModel) => ({
        directOfflineBookingRepository: new DirectOfflineBookingRepository(directOfflineBookingModel),
      }),
      inject: [getModelToken(DirectOfflineBooking.name, 'booking')],
    },
  ],
  exports: [
    BookingService,
    BookingRespository,
    CommissionService,
    BookingCommissionService,
    BookingOtherOTAService,
    BookingRefundService,
    'DirectOfflineBookingRepositories',
  ],
})
export class BookingModule { }
