import { Module } from '@nestjs/common';
import { DatabaseModule, VideoTutorialTypeDocument, VideoTutorialTypeSchema } from '@app/common';

import { VideosTypeController } from './videoType.controller';
import { VideosTypeRespository } from './videoType.respository';
import { VideosTypeService } from './videoType.service';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      {
        name: VideoTutorialTypeDocument.name,
        schema: VideoTutorialTypeSchema,
      },
    ]),
  ],
  controllers: [VideosTypeController],
  providers: [VideosTypeService, VideosTypeRespository],
  exports: [VideosTypeService],
})
export class VideosType {}
