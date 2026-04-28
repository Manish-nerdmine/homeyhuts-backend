import { ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestApplication, NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import {
  PROPERTY_ROUTE_V1_PREFIX,
  PROPERTY_ROUTE_PREFIX,
  DEFAULT_PROPERTY_API_VERSION,
  swaggerInit,
  AllExceptionsFilter,
} from '@app/common';

// for action re run
import { MainModule } from './main.module';
import { Transport } from '@nestjs/microservices';

import './instrument';

// Global error handlers for development
if (process.env.NODE_ENV !== 'production') {
  process.on('unhandledRejection', (reason, promise) => {
    console.error('\n' + '🔴'.repeat(40));
    console.error('⚠️  UNHANDLED PROMISE REJECTION');
    console.error('🔴'.repeat(40));
    console.error('Reason:', reason);
    console.error('Promise:', promise);
    console.error('🔴'.repeat(40) + '\n');
  });

  process.on('uncaughtException', (error) => {
    console.error('\n' + '🔴'.repeat(40));
    console.error('⚠️  UNCAUGHT EXCEPTION');
    console.error('🔴'.repeat(40));
    console.error('Error:', error);
    console.error('Stack:', error.stack);
    console.error('🔴'.repeat(40) + '\n');
    // Don't exit in development, but log prominently
  });
}

async function bootstrap() {
  const app = await NestFactory.create<NestApplication>(MainModule);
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
      defaultVersion: DEFAULT_PROPERTY_API_VERSION,
    })
    .setGlobalPrefix(PROPERTY_ROUTE_PREFIX);

  app.useGlobalPipes(new ValidationPipe({ whitelist: false }));
  app.useLogger(app.get(Logger));

  await app.startAllMicroservices();

  await swaggerInit(app, PROPERTY_ROUTE_V1_PREFIX);

  await app.listen(configService.get('HTTP_PORT'));
}
bootstrap();
