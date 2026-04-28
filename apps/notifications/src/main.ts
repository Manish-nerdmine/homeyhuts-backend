import { ConfigService } from '@nestjs/config';
import { BaseExceptionFilter, HttpAdapterHost, NestFactory } from '@nestjs/core';
import { Transport } from '@nestjs/microservices';
import { NotificationsModule } from './notifications.module';
import {
  AllExceptionsFilter,
  DEFAULT_NOTIFICATIONS_API_VERSION,
  ENUM_APP_ENVIRONMENT,
  NOTIFICATIONS_ROUTE_PREFIX,
} from '@app/common';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import { Logger } from 'nestjs-pino';
import * as Sentry from '@sentry/node';


async function bootstrap() {
  const app = await NestFactory.create(NotificationsModule);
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
      defaultVersion: DEFAULT_NOTIFICATIONS_API_VERSION,
    })
    .setGlobalPrefix(NOTIFICATIONS_ROUTE_PREFIX);

  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
  app.useLogger(app.get(Logger));

  await app.startAllMicroservices();

  if (configService.get('ENV') === ENUM_APP_ENVIRONMENT.PRODUCTION) {
    require('./instrument');
    const { httpAdapter } = app.get(HttpAdapterHost);
    Sentry.setupNestErrorHandler(app, new BaseExceptionFilter(httpAdapter));
  }

  await app.listen(configService.get('HTTP_PORT'));
}
bootstrap();
