import { Module } from '@nestjs/common';
import { DatabaseModule, ArticlesContentDocument, ArticlesContentSchema } from '@app/common';

import { ArticleController } from './article.controller';
import { ArticlesRespository } from './article.respository';
import { ArticleService } from './article.service';
import { ArticleType } from '../articleType/articleType.module';
@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      {
        name: ArticlesContentDocument.name,
        schema: ArticlesContentSchema,
      },
    ]),
    ArticleType,
  ],
  controllers: [ArticleController],
  providers: [ArticleService, ArticlesRespository],
  exports: [ArticleService],
})
export class ArticleContent {}
