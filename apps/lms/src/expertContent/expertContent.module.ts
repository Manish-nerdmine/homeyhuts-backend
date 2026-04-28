import { Module } from '@nestjs/common';
import { DatabaseModule, ExpertContactDocument, ExpertContactSchema } from '@app/common';

import { ExpertContentService } from './expertContent.service';
import { ExportsContentRepository } from './expertContent.repository';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([{ name: ExpertContactDocument.name, schema: ExpertContactSchema }]),
  ],
  providers: [ExpertContentService, ExportsContentRepository],
  exports: [ExpertContentService, ExportsContentRepository],
})
export class ExpertModule {}
