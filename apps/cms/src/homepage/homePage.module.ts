import { Module } from '@nestjs/common';
import { DatabaseModule, HomePageContentDocument, HomePageContentSchema } from '@app/common';

import { HomePageController } from './homePage.controller';
import { HomePageContentRespository } from './homePage.respository';
import { HomePageContentService } from './homePage.service';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      {
        name: HomePageContentDocument.name,
        schema: HomePageContentSchema,
      },
    ]),
  ],
  controllers: [HomePageController],
  providers: [HomePageContentService, HomePageContentRespository],
  exports: [HomePageContentService],
})
export class HomePageContent {}
