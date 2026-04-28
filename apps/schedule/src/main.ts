import { ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestApplication, NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import { SchedulingModule } from './schedule.module';
import { Transport } from '@nestjs/microservices';
import {
  AllExceptionsFilter,
  swaggerInit,
  SCHEDULE_ROUTE_V1_PREFIX,
  SCHEDULE_ROUTE_PREFIX,
  DEFAULT_SCHEDULE_API_VERSION,
} from '@app/common';

async function bootstrap() {
  const app = await NestFactory.create<NestApplication>(SchedulingModule, {
    cors: true,
  });
  const configService = app.get(ConfigService);

  app.useGlobalFilters(new AllExceptionsFilter());

  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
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
      defaultVersion: DEFAULT_SCHEDULE_API_VERSION,
    })
    .setGlobalPrefix(SCHEDULE_ROUTE_PREFIX);
  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
  app.useLogger(app.get(Logger));

  await app.startAllMicroservices();
  await swaggerInit(app, SCHEDULE_ROUTE_V1_PREFIX);
  await app.listen(configService.get('HTTP_PORT'));
}
bootstrap();
