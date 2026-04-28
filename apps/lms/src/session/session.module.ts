import { Module } from '@nestjs/common';
import { SessionService } from './session.service';
import { SessionController } from './session.controller';
import {
  AUTH_SERVICE,
  DatabaseModule,
  HealthModule,
  SessionDocument,
  SessionSchema,
} from '@app/common';
import { SessionRespository } from './session.repository';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { envValidationSchema } from '../schema/config.schema';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { LoggerModule } from 'nestjs-pino';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([{ name: SessionDocument.name, schema: SessionSchema }]),
  ],
  controllers: [SessionController],
  providers: [SessionService, SessionRespository],
  exports: [SessionService, SessionRespository],
})
export class SessionModule {}
