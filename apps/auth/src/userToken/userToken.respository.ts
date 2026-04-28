import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AbstractRepository, UserTokenDocument } from '@app/common';
import { DeleteTokenDto } from './dto/deleteToken.dto';

@Injectable()
export class UserTokenRespository extends AbstractRepository<UserTokenDocument> {
  protected readonly logger = new Logger(UserTokenDocument.name);

  constructor(@InjectModel(UserTokenDocument.name) userTokenModel: Model<UserTokenDocument>) {
    super(userTokenModel);
  }

  async removeExistingToken(deletedOtpDto: DeleteTokenDto) {
    await this.model.deleteMany({ ...deletedOtpDto }).exec();
  }
}
