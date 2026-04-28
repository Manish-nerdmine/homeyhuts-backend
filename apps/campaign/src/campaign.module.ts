import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { LoggerModule, HealthModule, NOTIFICATIONS_SERVICE, AUTH_SERVICE } from '@app/common';

import { SentryModule, SentryGlobalFilter } from '@sentry/nestjs/setup';

import { envValidationSchema } from './schema/config.schema';
// import { CamaignEntriesModule } from './campaign-entries/campaign-entries.module';
// import { CampaignTypeModule } from './campaign-type/campaign-type.module';
import { CampaignsModule } from './campaigns/campaigns.module';
import { ContactModule } from './contact/contact.module';
import { PropertyPatnerListModule } from './propertyManageCampaign/propertyInformation.module';
import { PropertyBecomePatnerModule } from './propertyBacamePatner/propertyPatner.module';
// import { ContactModule } from './contact/contact.module';

@Module({
  imports: [
    SentryModule.forRoot(),
    CampaignsModule,
    // CampaignTypeModule,
    // CamaignEntriesModule,
    ContactModule,
    PropertyPatnerListModule,
    PropertyBecomePatnerModule,
    LoggerModule,
    ConfigModule.forRoot({
      envFilePath: 'apps/campaign/.env',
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
    HealthModule,
  ],
  providers: [
    {
      provide: APP_FILTER,
      useClass: SentryGlobalFilter,
    },
  ],
})
export class CampaignModule {}
