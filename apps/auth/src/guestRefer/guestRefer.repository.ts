import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AbstractRepository, GuestReferedUserDocument } from '@app/common';

@Injectable()
export class GuestReferRespository extends AbstractRepository<GuestReferedUserDocument> {
  protected readonly logger = new Logger(GuestReferRespository.name);

  constructor(
    @InjectModel(GuestReferedUserDocument.name) GuestReferalModel: Model<GuestReferedUserDocument>,
  ) {
    super(GuestReferalModel);
  }
}
