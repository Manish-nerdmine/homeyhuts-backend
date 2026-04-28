import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { AbstractRepository, ExpertContactDocument } from '@app/common';
import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class ExportsContentRepository extends AbstractRepository<ExpertContactDocument> {
  protected readonly logger = new Logger(ExpertContactDocument.name);

  constructor(
    @InjectModel(ExpertContactDocument.name) experttModule: Model<ExpertContactDocument>,
  ) {
    super(experttModule);
  }

  async getByCode(code: string) {
    return await this.model.findOne({ code });
  }
}
