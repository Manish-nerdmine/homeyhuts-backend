import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

import { VideosTypeService } from './videoType.service';

@ApiTags('VideosType')
@Controller('video-type')
export class VideosTypeController {
  constructor(private readonly videosTypeService: VideosTypeService) {}

  @Get()
  async get() {
    return this.videosTypeService.get();
  }
}
