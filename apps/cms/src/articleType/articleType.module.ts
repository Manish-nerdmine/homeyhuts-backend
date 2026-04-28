import { Module } from '@nestjs/common';
import { DatabaseModule, ArticlesTypeDocument, ArticlesTypeSchema } from '@app/common';

import { ArticleTypeController } from './articleType.controller';
import { ArticlesTypeRespository } from './articleType.respository';
import { ArticleTypeService } from './articleType.service';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      {
        name: ArticlesTypeDocument.name,
        schema: ArticlesTypeSchema,
      },
    ]),
  ],
  controllers: [ArticleTypeController],
  providers: [ArticleTypeService, ArticlesTypeRespository],
  exports: [ArticleTypeService],
})
export class ArticleType {}
