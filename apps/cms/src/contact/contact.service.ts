import { Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import { sendResponse } from '@app/common';
import { ContactRespository } from './contact.respository';
import { ContactDto } from './dto/contact.dto';

@Injectable()
export class ContactService {
  constructor(private readonly contactRespository: ContactRespository) {}

  async create(contactDto: ContactDto) {
    const contact = await this.contactRespository.create(contactDto);
    return sendResponse('contact', contact);
  }

  async getAll() {
    const contact = await this.contactRespository.getAll();
    return sendResponse('contact', contact);
  }

  async getById(_id: Types.ObjectId) {
    const contact = await this.contactRespository.getById(_id);
    return sendResponse('contact', contact);
  }

  async delete(_id: Types.ObjectId) {
    await this.contactRespository.findOneAndDelete({ _id });
    return sendResponse('Article Type is deleted');
  }
}
