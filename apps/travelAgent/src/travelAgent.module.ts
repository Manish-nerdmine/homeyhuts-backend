import { LoggerModule, AUTH_SERVICE, NOTIFICATIONS_SERVICE, BOOKING_SERVICE } from '@app/common';
import { Module } from '@nestjs/common';
import { RedisClientOptions } from 'redis';
import { ScheduleModule } from '@nestjs/schedule';
import { CacheModule } from '@nestjs/cache-manager';
import { redisStore } from 'cache-manager-redis-yet';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { CommonModule } from '@app/common/repositories/common.module';

import { envValidationSchema } from './schema/config.schema';
import { TravelAgentService } from './travelAgent.service';
import { TravelAgentController, TravelAgentAdminController } from './travelAgent.controller';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    CommonModule,
    ConfigModule.forRoot({
      envFilePath: 'apps/travelAgent/.env',
      isGlobal: true,
      validationSchema: envValidationSchema,
    }),
    LoggerModule,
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
      ],
      isGlobal: true,
    }),
  ],
  controllers: [TravelAgentController, TravelAgentAdminController],
  providers: [TravelAgentService],
})
export class TravelAgentModule {}
