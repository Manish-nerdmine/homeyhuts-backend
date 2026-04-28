import { Module } from '@nestjs/common';
import { RescheduleService } from './reschedule.service';
import {
  AUTH_SERVICE,
  DatabaseModule,
  HealthModule,
  RescheduleDocument,
  RescheduleSchema,
} from '@app/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { envValidationSchema } from '../schema/config.schema';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { LoggerModule } from 'nestjs-pino';
import { RescheduleRespository } from './reschedule.repository';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([{ name: RescheduleDocument.name, schema: RescheduleSchema }]),
  ],
  providers: [RescheduleService, RescheduleRespository],
  exports: [RescheduleService, RescheduleRespository],
})
export class RescheduleModule {}
