import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import {
  DatabaseModule,
  HealthModule,
  LoggerModule,
  UserActivity,
  UserActivitySchema,
  MessageTemplate,
  MessageTemplateSchema,
} from '@app/common';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { UsersActivityRepository, MessageTemplateRepository } from './notifications.repository';
import { envValidationSchema } from './schema/config.schema';

import { SentryModule, SentryGlobalFilter } from '@sentry/nestjs/setup';


@Module({
  imports: [
    SentryModule.forRoot(),
    DatabaseModule,
    DatabaseModule.forFeature([{ name: UserActivity.name, schema: UserActivitySchema }]),
    DatabaseModule.forFeature([{ name: MessageTemplate.name, schema: MessageTemplateSchema }]),
    ConfigModule.forRoot({
      envFilePath: 'apps/notifications/.env',
      isGlobal: true,
      validationSchema: envValidationSchema,
    }),
    LoggerModule,
    HealthModule,
  ],
  controllers: [NotificationsController],
  providers: [
    {
      provide: APP_FILTER,
      useClass: SentryGlobalFilter,
    },
    NotificationsService,
    UsersActivityRepository,
    MessageTemplateRepository,
  ],
})
export class NotificationsModule {}
