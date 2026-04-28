import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { AbstractRepository, SessionDocument } from '@app/common';
import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class SessionRespository extends AbstractRepository<SessionDocument> {
  protected readonly logger = new Logger(SessionDocument.name);

  constructor(@InjectModel(SessionDocument.name) sessionModel: Model<SessionDocument>) {
    super(sessionModel);
  }
}
