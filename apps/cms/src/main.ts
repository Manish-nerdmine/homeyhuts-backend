import { ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestApplication, NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import { json, urlencoded } from 'express';

import { ContentManagementModule } from './contentManagement.module';
import {
  CMS_ROUTE_V1_PREFIX,
  CMS_ROUTE_PREFIX,
  DEFAULT_CMS_API_VERSION,
  swaggerInit,
  AllExceptionsFilter,
} from '@app/common';

import './instrument.ts';

async function bootstrap() {
  const app = await NestFactory.create<NestApplication>(ContentManagementModule, {
    cors: true,
  });
  const configService = app.get(ConfigService);

  app.use(json({ limit: '50mb' }));
  app.use(urlencoded({ limit: '50mb', extended: true }));
  app.enableCors();

  app.useGlobalFilters(new AllExceptionsFilter());

  app.enableVersioning({
    type: VersioningType.URI,
    prefix: CMS_ROUTE_V1_PREFIX,
  });

  app
    .enableVersioning({
      type: VersioningType.URI,
      defaultVersion: DEFAULT_CMS_API_VERSION,
    })
    .setGlobalPrefix(CMS_ROUTE_PREFIX);

  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
  app.useLogger(app.get(Logger));

  await swaggerInit(app, CMS_ROUTE_V1_PREFIX);

  await app.listen(configService.get('HTTP_PORT'));
}
bootstrap();
