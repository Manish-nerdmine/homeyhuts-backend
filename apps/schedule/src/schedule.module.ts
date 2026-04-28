import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { ClientsModule, Transport } from '@nestjs/microservices';
import {
  LoggerModule,
  DatabaseModule,
  HealthModule,
  CronjobInstanceSchema,
  CronJobsInstanceDocument,
  NOTIFICATIONS_SERVICE,
  PROPERTY_SERVICE,
  BOOKING_SERVICE,
  AUTH_SERVICE,
  HostPlanSettingRepository,
  HostDueRepository,
  SubscriptionPlanRepository,
  HostPlanSetting,
  HostPlanSettingSchema,
  HostDue,
  HostDueSchema,
  SubscriptionPlan,
  SubscriptionPlanSchema,
  HostInvoiceAndReceiptCounter,
  HostInvoiceAndReceiptCounterSchema,
  HostInvoiceAndReceiptCounterRepository,
} from '@app/common';
import { RazorpayService } from '@app/common/razorpay/razorpay.service';
import { getModelToken } from '@nestjs/mongoose';

import { envValidationSchema } from './schema/config.schema';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ScheduleService } from './schedule.service';
import { SecheduleController } from './schedule.controller';
import { CronJobInstanceRepository } from './schedule.repository';
import { HttpModule } from '@nestjs/axios';
import { BookingAlertSchedulerModule } from './bookingAlertScheduler/bookingAlertScheduler.module';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    HttpModule,
    DatabaseModule,
    DatabaseModule.forFeature([
      { name: CronJobsInstanceDocument.name, schema: CronjobInstanceSchema },
    ]),
    DatabaseModule.forFeature([
      { name: HostPlanSetting.name, schema: HostPlanSettingSchema },
      { name: HostDue.name, schema: HostDueSchema },
      { name: SubscriptionPlan.name, schema: SubscriptionPlanSchema },
      { name: HostInvoiceAndReceiptCounter.name, schema: HostInvoiceAndReceiptCounterSchema },
    ], 'hostItYourself'),
    LoggerModule,
    HealthModule,
    BookingAlertSchedulerModule,
    ConfigModule.forRoot({
      envFilePath: 'apps/schedule/.env',
      isGlobal: true,
      validationSchema: envValidationSchema,
    }),
    ClientsModule.registerAsync({
      clients: [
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
        {
          name: PROPERTY_SERVICE,
          useFactory: (configService: ConfigService) => ({
            transport: Transport.TCP,
            options: {
              host: configService.get('PROPERTY_TCP_HOST'),
              port: configService.get('PROPERTY_TCP_PORT'),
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
      ],
      isGlobal: true,
    }),
  ],
  controllers: [SecheduleController],
  providers: [
    ScheduleService,
    CronJobInstanceRepository,
    RazorpayService,
    {
      provide: HostPlanSettingRepository,
      useFactory: (model) => new HostPlanSettingRepository(model),
      inject: [getModelToken(HostPlanSetting.name, 'hostItYourself')],
    },
    {
      provide: HostDueRepository,
      useFactory: (hostDueModel, hostInvoiceAndReceiptCounterModel) => new HostDueRepository(hostDueModel, hostInvoiceAndReceiptCounterModel),
      inject: [getModelToken(HostDue.name, 'hostItYourself'), getModelToken(HostInvoiceAndReceiptCounter.name, 'hostItYourself')],
    },
    {
      provide: SubscriptionPlanRepository,
      useFactory: (model) => new SubscriptionPlanRepository(model),
      inject: [getModelToken(SubscriptionPlan.name, 'hostItYourself')],
    },
    {
      provide: HostInvoiceAndReceiptCounterRepository,
      useFactory: (model) => new HostInvoiceAndReceiptCounterRepository(model),
      inject: [getModelToken(HostInvoiceAndReceiptCounter.name, 'hostItYourself')],
    },
  ],
  exports: [ScheduleService],
})
export class SchedulingModule {}
