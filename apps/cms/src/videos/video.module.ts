import { Module } from '@nestjs/common';
import { DatabaseModule, VideoTutorialDocument, VideoTutorialSchema } from '@app/common';

import { VideosController } from './video.controller';
import { VideosRespository } from './video.respository';
import { VideosService } from './video.service';
import { VideosType } from '../videoType/videoType.module';

@Module({
  imports: [
    VideosType,
    DatabaseModule,
    DatabaseModule.forFeature([
      {
        name: VideoTutorialDocument.name,
        schema: VideoTutorialSchema,
      },
    ]),
  ],
  controllers: [VideosController],
  providers: [VideosService, VideosRespository],
  exports: [VideosService],
})
export class Videos {}
