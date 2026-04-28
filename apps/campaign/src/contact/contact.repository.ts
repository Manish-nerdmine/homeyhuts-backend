import { Injectable, Logger } from '@nestjs/common';
import { AbstractRepository } from '@app/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ContactDocument } from '../models';

@Injectable()
export class ContactRepository extends AbstractRepository<ContactDocument> {
  protected readonly logger = new Logger(ContactRepository.name);

  constructor(
    @InjectModel(ContactDocument.name)
    ContactDocumenteModel: Model<ContactDocument>,
  ) {
    super(ContactDocumenteModel);
  }
}
