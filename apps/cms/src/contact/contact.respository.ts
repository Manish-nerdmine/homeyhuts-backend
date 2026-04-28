import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AbstractRepository, ContectDocument } from '@app/common';
import { ContactDto } from './dto/contact.dto';

@Injectable()
export class ContactRespository extends AbstractRepository<ContectDocument> {
  protected readonly logger = new Logger(ContactRespository.name);

  constructor(
    @InjectModel(ContectDocument.name)
    ContactTypeModel: Model<ContectDocument>,
  ) {
    super(ContactTypeModel);
  }

  async create(contactDto: ContactDto) {
    return await this.model.create(contactDto);
  }

  async getById(_id: Types.ObjectId) {
    return await this.model.findById({ _id: _id });
  }

  async getAll() {
    return await this.model.find();
  }
}
