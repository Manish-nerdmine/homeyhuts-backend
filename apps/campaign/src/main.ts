import { ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestApplication, NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import {
  CAMPAIGN_ROUTE_PREFIX,
  CAMPAIGN_ROUTE_V1_PREFIX,
  DEFAULT_COMPAIGN_API_VERSION,
  swaggerInit,
} from '@app/common';

import { CampaignModule } from './campaign.module';

import './instrument.ts';

async function bootstrap() {
  const app = await NestFactory.create<NestApplication>(CampaignModule, {
    cors: true,
  });
  const configService = app.get(ConfigService);

  app.enableVersioning({
    type: VersioningType.URI,
    prefix: CAMPAIGN_ROUTE_V1_PREFIX,
  });

  app
    .enableVersioning({
      type: VersioningType.URI,
      defaultVersion: DEFAULT_COMPAIGN_API_VERSION,
    })
    .setGlobalPrefix(CAMPAIGN_ROUTE_PREFIX);

  app.useGlobalPipes(new ValidationPipe({ whitelist: false }));
  app.useLogger(app.get(Logger));

  await swaggerInit(app, CAMPAIGN_ROUTE_V1_PREFIX);

  await app.listen(configService.get('HTTP_PORT'));
}
bootstrap();
