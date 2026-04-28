import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AbstractRepository, ArticlesTypeDocument } from '@app/common';
import { ArticleTypeDto } from './dto/articleTypDto.dto';

@Injectable()
export class ArticlesTypeRespository extends AbstractRepository<ArticlesTypeDocument> {
  protected readonly logger = new Logger(ArticlesTypeRespository.name);

  constructor(
    @InjectModel(ArticlesTypeDocument.name)
    ArticlesTypeModel: Model<ArticlesTypeDocument>,
  ) {
    super(ArticlesTypeModel);
  }

  async create(articleTypeDto: ArticleTypeDto) {
    return await this.model.create(articleTypeDto);
  }

  async getById(_id: Types.ObjectId) {
    return await this.model.findById({ _id: _id });
  }

  async getAll() {
    return await this.model.find();
  }
}
