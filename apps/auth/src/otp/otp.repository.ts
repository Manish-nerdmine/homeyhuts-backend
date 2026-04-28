import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AbstractRepository, OtpDocument } from '@app/common';

import { DeleteOtpDto } from './dto';
@Injectable()
export class OtpRespository extends AbstractRepository<OtpDocument> {
  protected readonly logger = new Logger(OtpRespository.name);

  constructor(@InjectModel(OtpDocument.name) OtpModel: Model<OtpDocument>) {
    super(OtpModel);
  }

  async removeExistingOtp(deletedOtpDto: DeleteOtpDto) {
    await this.model.deleteMany({ ...deletedOtpDto }).exec();
  }
  
}
