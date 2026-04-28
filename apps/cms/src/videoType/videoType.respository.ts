import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AbstractRepository, VideoTutorialTypeDocument } from '@app/common';

@Injectable()
export class VideosTypeRespository extends AbstractRepository<VideoTutorialTypeDocument> {
  protected readonly logger = new Logger(VideosTypeRespository.name);

  constructor(
    @InjectModel(VideoTutorialTypeDocument.name)
    VideosTypeModel: Model<VideoTutorialTypeDocument>,
  ) {
    super(VideosTypeModel);
  }

  async getAll() {
    return await this.model.find();
  }
}
