import { Injectable } from '@nestjs/common';
import { sendResponse } from '@app/common';
import { VideosTypeRespository } from './videoType.respository';

@Injectable()
export class VideosTypeService {
  constructor(private readonly videosTypeRespository: VideosTypeRespository) {}

  async get() {
    const videosType = await this.videosTypeRespository.getAll();
    return sendResponse('', videosType);
  }

  async findOne(name: string) {
    return await this.videosTypeRespository.findOne({ name: name });
  }
}
