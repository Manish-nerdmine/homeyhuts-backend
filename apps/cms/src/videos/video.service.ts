import { Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import { sendResponse } from '@app/common';
import { VideosRespository } from './video.respository';
import { VideosDto } from './dto/videoDto.dto';
import { UpdateVideoDto } from './dto/updateVideoDto.dto';
import { GetSearchByName } from './dto/getByNameDto.dto';
import { VideosTypeService } from '../videoType/videoType.service';

@Injectable()
export class VideosService {
  constructor(
    private readonly videosRespository: VideosRespository,
    private readonly videosTypeService: VideosTypeService,
  ) {}

  async create(videosDto: VideosDto) {
    const videoTypeId = videosDto.videoTutorialTypeId;

    const videos = await this.videosRespository.createVideo(videosDto, videoTypeId);
    return sendResponse('', videos);
  }

  async getAll(getSearchByName: GetSearchByName) {
    const videos = await this.videosRespository.getAll(getSearchByName);
    return sendResponse('', videos);
  }

  async update(_id: Types.ObjectId, updateVideoDto: UpdateVideoDto) {
    const videos = await this.videosRespository.update(_id, updateVideoDto);
    return sendResponse('', videos);
  }

  async delete(_id: Types.ObjectId) {
    await this.videosRespository.delete(_id);
    return sendResponse('Video delete');
  }

  async getById(_id: Types.ObjectId) {
    const videos = await this.videosRespository.getById(_id);
    return sendResponse('', videos);
  }
}
