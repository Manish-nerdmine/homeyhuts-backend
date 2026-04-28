import { Module } from '@nestjs/common';
import { ScheduleLinkService } from './scheduleLink.service';
import {
  AUTH_SERVICE,
  DatabaseModule,
  HealthModule,
  ScheduleLinkDocument,
  ScheduleLinkSchema,
} from '@app/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { envValidationSchema } from '../schema/config.schema';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { LoggerModule } from 'nestjs-pino';
import { ScheduleLinkRespository } from './scheduleLink.repository';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([{ name: ScheduleLinkDocument.name, schema: ScheduleLinkSchema }]),
  ],
  providers: [ScheduleLinkService, ScheduleLinkRespository],
  exports: [ScheduleLinkService, ScheduleLinkRespository],
})
export class ScheduleLinkModule {}
