import { ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestApplication, NestFactory } from '@nestjs/core';
import { Transport } from '@nestjs/microservices';
import { Logger } from 'nestjs-pino';

import {
  AUTH_ROUTE_PREFIX,
  DEFAULT_AUTH_API_VERSION,
  APP_ROUTE_V1_PREFIX,
  swaggerInit,
  AllExceptionsFilter,
} from '@app/common';

import { AuthModule } from './auth/auth.module';

import './instrument.ts';

async function bootstrap() {
  const app = await NestFactory.create<NestApplication>(AuthModule, { cors: true });
  const configService = app.get(ConfigService);

  app.enableCors();

  app.useGlobalFilters(new AllExceptionsFilter());

  app.connectMicroservice({
    transport: Transport.TCP,
    options: {
      host: configService.get('TCP_HOST'),
      port: configService.get('TCP_PORT'),
      retryAttempts: 2,
      retryDelay: 1000,
    },
  });

  app
    .enableVersioning({
      type: VersioningType.URI,
      defaultVersion: DEFAULT_AUTH_API_VERSION,
    })
    .setGlobalPrefix(AUTH_ROUTE_PREFIX);

  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
  app.useLogger(app.get(Logger));

  await app.startAllMicroservices();

  await swaggerInit(app, APP_ROUTE_V1_PREFIX);

  await app.listen(configService.get('HTTP_PORT'));
}

bootstrap();
