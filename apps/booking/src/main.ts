import { Logger } from 'nestjs-pino';
import { ConfigService } from '@nestjs/config';
import { NestApplication, NestFactory } from '@nestjs/core';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import {
  AllExceptionsFilter,
  BOOKING_ROUTE_PREFIX,
  BOOKING_ROUTE_V1_PREFIX,
  DEFAULT_BOOKING_API_VERSION,
  swaggerInit,
} from '@app/common';

import { BookingModule } from './booking.module';
import { Transport } from '@nestjs/microservices';

import './instrument';

async function bootstrap() {
  const app = await NestFactory.create<NestApplication>(BookingModule, {
    cors: true,
    rawBody: true,
  });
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
      defaultVersion: DEFAULT_BOOKING_API_VERSION,
    })
    .setGlobalPrefix(BOOKING_ROUTE_PREFIX);

  app.useGlobalPipes(new ValidationPipe({ whitelist: false }));
  app.useLogger(app.get(Logger));

  await app.startAllMicroservices();

  await swaggerInit(app, BOOKING_ROUTE_V1_PREFIX);

  await app.listen(configService.get('HTTP_PORT'));
}

bootstrap();
