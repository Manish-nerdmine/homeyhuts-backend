import { Module } from '@nestjs/common';
import { CalendlyEventService } from './calendlyEvent.service';
import {
  AUTH_SERVICE,
  DatabaseModule,
  HealthModule,
  CalendlyEventDocument,
  CalendlyEventSchema,
} from '@app/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { envValidationSchema } from '../schema/config.schema';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { LoggerModule } from 'nestjs-pino';
import { CalendlyEventRespository } from './calendlyEvent.repository';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([{ name: CalendlyEventDocument.name, schema: CalendlyEventSchema }]),
  ],
  providers: [CalendlyEventService, CalendlyEventRespository],
  exports: [CalendlyEventService, CalendlyEventRespository],
})
export class CalendlyEventModule {}
