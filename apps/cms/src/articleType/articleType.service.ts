import { Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import { sendResponse } from '@app/common';
import { ArticlesTypeRespository } from './articleType.respository';
import { ArticleTypeDto } from './dto/articleTypDto.dto';

@Injectable()
export class ArticleTypeService {
  constructor(private readonly articlesTypeRespository: ArticlesTypeRespository) {}

  async create(articleTypeDto: ArticleTypeDto) {
    const articleType = await this.articlesTypeRespository.create(articleTypeDto);
    return sendResponse('articleType', articleType);
  }

  async getAll() {
    const articleType = await this.articlesTypeRespository.getAll();
    return sendResponse('articleType', articleType);
  }

  async getById(_id: Types.ObjectId) {
    const articleType = await this.articlesTypeRespository.getById(_id);
    return sendResponse('Article Tyoe', articleType);
  }

  async delete(_id: Types.ObjectId) {
    await this.articlesTypeRespository.findOneAndDelete({ _id });
    return sendResponse('Article Type is deleted');
  }
}
