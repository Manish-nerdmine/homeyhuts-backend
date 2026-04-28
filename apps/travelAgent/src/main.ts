import {
  AllExceptionsFilter,
  swaggerInit,
  TRAVEL_AGENT_ROUTE_PREFIX,
  TRAVEL_AGENT_ROUTE_V1_PREFIX,
} from '@app/common';
import { NestApplication, NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { ValidationPipe } from '@nestjs/common';
import { Logger } from 'nestjs-pino';

import { TravelAgentModule } from './travelAgent.module';
import { Transport } from '@nestjs/microservices';

async function bootstrap() {
  const app = await NestFactory.create<NestApplication>(TravelAgentModule, { cors: true });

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

  app.setGlobalPrefix(TRAVEL_AGENT_ROUTE_PREFIX);
  app.useGlobalPipes(new ValidationPipe({ whitelist: false }));
  app.useLogger(app.get(Logger));

  await app.startAllMicroservices();

  await swaggerInit(app, TRAVEL_AGENT_ROUTE_V1_PREFIX);

  await app.listen(configService.get('HTTP_PORT'));
}

bootstrap();
