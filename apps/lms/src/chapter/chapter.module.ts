import {
  AUTH_SERVICE,
  DatabaseModule,
  HealthModule,
  ChapterDocument,
  ChapterSchema,
} from '@app/common';
import { LoggerModule } from 'nestjs-pino';
import { ChapterService } from './chapter.service';
import { Module, forwardRef } from '@nestjs/common';
import { ClientsModule, Transport } from '@nestjs/microservices';

import { LmsModule } from '../lms.module';
import { envValidationSchema } from '../schema/config.schema';

import { ChapterController } from './chapter.controller';
import { ChapterRespository } from './chapter.repository';
import { ConfigModule, ConfigService } from '@nestjs/config';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([{ name: ChapterDocument.name, schema: ChapterSchema }]),
    forwardRef(() => LmsModule),
  ],
  controllers: [ChapterController],
  providers: [ChapterService, ChapterRespository],
  exports: [ChapterService, ChapterRespository],
})
export class ChapterModule {}
