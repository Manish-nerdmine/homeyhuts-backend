import {
  AllExceptionsFilter,
  HOST_IT_YOURSELF_ROUTE_PREFIX,
  HOST_IT_YOURSELF_ROUTE_V1_PREFIX,
  swaggerInit,
} from '@app/common';
import { NestApplication, NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { ValidationPipe } from '@nestjs/common';
import { Logger } from 'nestjs-pino';

import { HostItYourselfModule } from './hostItYourself.module';
import { Transport } from '@nestjs/microservices';

import './instrument';

async function bootstrap() {
  const app = await NestFactory.create<NestApplication>(HostItYourselfModule, { cors: true });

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

  app.setGlobalPrefix(HOST_IT_YOURSELF_ROUTE_PREFIX);
  app.useGlobalPipes(new ValidationPipe({ whitelist: false }));
  app.useLogger(app.get(Logger));

  await app.startAllMicroservices();
  await swaggerInit(app, HOST_IT_YOURSELF_ROUTE_V1_PREFIX);
  await app.listen(configService.get('HTTP_PORT'));
}

bootstrap();
