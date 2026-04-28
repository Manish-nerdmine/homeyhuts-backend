import { Logger } from 'nestjs-pino';
import { json, urlencoded } from 'express';
import { ConfigService } from '@nestjs/config';
import { NestApplication, NestFactory } from '@nestjs/core';
import { ValidationPipe, VersioningType } from '@nestjs/common';

import {
  swaggerInit,
  AllExceptionsFilter,
  FILES_ROUTE_PREFIX,
  DEFAULT_FILES_API_VERSION,
  FILES_ROUTE_V1_PREFIX,
} from '@app/common';

import { FilesModule } from './files.module';

async function bootstrap() {
  const app = await NestFactory.create<NestApplication>(FilesModule);
  const configService = app.get(ConfigService);

  app.use(json({ limit: '50mb' }));
  app.use(urlencoded({ limit: '50mb', extended: true }));

  app.enableCors();

  app.useGlobalFilters(new AllExceptionsFilter());

  app
    .enableVersioning({
      type: VersioningType.URI,
      defaultVersion: DEFAULT_FILES_API_VERSION,
    })
    .setGlobalPrefix(FILES_ROUTE_PREFIX);

  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
  app.useLogger(app.get(Logger));

  await app.startAllMicroservices();

  // RE-RUN

  await swaggerInit(app, FILES_ROUTE_V1_PREFIX);

  await app.listen(configService.get('HTTP_PORT'));
}
bootstrap();
