import { Logger } from 'nestjs-pino';
import {
  swaggerInit,
  AllExceptionsFilter,
  DEFAULT_LMS_API_VERSION,
  LMS_ROUTE_PREFIX,
  LMS_ROUTE_V1_PREFIX,
} from '@app/common';
import { ConfigService } from '@nestjs/config';
import { Transport } from '@nestjs/microservices';
import { NestApplication, NestFactory } from '@nestjs/core';
import { ValidationPipe, VersioningType } from '@nestjs/common';

import { LmsModule } from './lms.module';

import './instrument.ts';

async function bootstrap() {
  const app = await NestFactory.create<NestApplication>(LmsModule, { cors: true });
  const configService = app.get(ConfigService);

  app.enableCors();

  app.useGlobalFilters(new AllExceptionsFilter());

  app.connectMicroservice({
    transport: Transport.TCP,
    options: {
      host: configService.get('TCP_HOST'),
      port: configService.get('TCP_PORT'),
    },
  });

  app
    .enableVersioning({
      type: VersioningType.URI,
      defaultVersion: DEFAULT_LMS_API_VERSION,
    })
    .setGlobalPrefix(LMS_ROUTE_PREFIX);

  app.useGlobalPipes(new ValidationPipe({ whitelist: false }));
  app.useLogger(app.get(Logger));

  await app.startAllMicroservices();

  await swaggerInit(app, LMS_ROUTE_V1_PREFIX);

  await app.listen(configService.get('HTTP_PORT'));
}
bootstrap();
