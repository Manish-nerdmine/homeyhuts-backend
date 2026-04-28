import { Module, forwardRef } from '@nestjs/common';
import { AppointmentService } from './appointment.service';
import { AppointmentController } from './appointment.controller';
import {
  AUTH_SERVICE,
  DatabaseModule,
  HealthModule,
  AppointmentDocument,
  AppointmentSchema,
} from '@app/common';
import { AppointmentRespository } from './appointment.repository';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { envValidationSchema } from '../schema/config.schema';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { LoggerModule } from 'nestjs-pino';
import { RescheduleModule } from '../reschedule/reschedule.module';
import { CalendlyEventModule } from '../calendlyEvent/calendlyEvent.module';
import { ScheduleLinkModule } from '../scheduleLink/scheduleLink.module';
import { LmsModule } from '../lms.module';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([{ name: AppointmentDocument.name, schema: AppointmentSchema }]),
    AppointmentModule,
    RescheduleModule,
    CalendlyEventModule,
    ScheduleLinkModule,
    forwardRef(() => LmsModule),
  ],
  controllers: [AppointmentController],
  providers: [AppointmentService, AppointmentRespository],
  exports: [AppointmentService, AppointmentRespository],
})
export class AppointmentModule {}
