import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import {
  AUTH_SERVICE,
  DatabaseModule,
  HealthModule,
  LoggerModule,
  NOTIFICATIONS_SERVICE,
  PROPERTY_SERVICE,
  UserPasscodeDocument,
  UserPasscodeSchema,
  HOST_IT_YOURSELF,
} from '@app/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { CacheModule } from '@nestjs/cache-manager';

import { RedisClientOptions } from 'redis';
import { redisStore } from 'cache-manager-redis-yet';
import { SentryModule, SentryGlobalFilter } from '@sentry/nestjs/setup';

import { envValidationSchema } from '../lib/schema/config.schema';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PasscodeModule } from '../passcode/passcode.module';
import { PasscodeService } from '../passcode/passcode.service';
import { PasscodeRepository } from '../passcode/passcode.repository';
import { AdminUserModule } from '../adminUser/adminUser.module';
import { HostUserModule } from '../hostUser/hostUser.module';
import { MastersModule } from '../masters/masters.module';
import { UserSubTypeModule } from '../userSubType/userSubType.module';
import { OtpModule } from '../otp/otp.module';
import { UserDocVerificationModule } from '../userDocVerification/userDocVerification.module';
import { UserVerificationModule } from '../userVerification/userVerification.module';
import { UserFilesModule } from '../userFiles/userFiles.module';
import { PropertyOwnerUserModule } from '../propertyOwnerUser/propertyOwnerUser.module';
import { AuthAdminController } from './auth.admin.controller';

import { UserTypeModule } from '../userType/userType.module';
import { UserTypeController } from '../userType/userType.controller';
import { UserTypeService } from '../userType/userType.service';

@Module({
  imports: [
    SentryModule.forRoot(),
    DatabaseModule,
    DatabaseModule.forFeature([{ name: UserPasscodeDocument.name, schema: UserPasscodeSchema }]),
    LoggerModule,
    ConfigModule.forRoot({
      envFilePath: 'apps/auth/.env',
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
              host: configService.get('TCP_HOST'),
              port: configService.get('TCP_PORT'),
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
      ],
      isGlobal: true,
    }),
    PasscodeModule,
    HealthModule,
    AdminUserModule,
    HostUserModule,
    MastersModule,
    UserSubTypeModule,
    OtpModule,
    UserDocVerificationModule,
    UserVerificationModule,
    UserFilesModule,
    PropertyOwnerUserModule,
    UserTypeModule,
  ],
  controllers: [AuthController, AuthAdminController, UserTypeController],
  providers: [
    {
      provide: APP_FILTER,
      useClass: SentryGlobalFilter,
    },
    AuthService,
    PasscodeService,
    PasscodeRepository,
    ClientsModule,
    OtpModule,
    UserTypeService,
  ],
})
export class AuthModule {}
