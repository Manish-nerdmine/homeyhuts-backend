import { Module } from '@nestjs/common';
import { HealthModule, LoggerModule } from '@app/common';
import { ConfigModule } from '@nestjs/config';

import { envValidationSchema } from './schema/config.schema';
import { FilesController } from './files.controller';
import { FilesService } from './files.service';

@Module({
  imports: [
    LoggerModule,
    ConfigModule.forRoot({
      envFilePath: 'apps/files/.env',
      isGlobal: true,
      validationSchema: envValidationSchema,
    }),
    HealthModule
  ],
  controllers: [FilesController],
  providers: [FilesService],
})
export class FilesModule {}
