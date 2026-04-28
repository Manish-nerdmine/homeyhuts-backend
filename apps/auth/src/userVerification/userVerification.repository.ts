import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { Injectable, Logger } from '@nestjs/common';
import { AbstractRepository, UserVerificationDocument } from '@app/common';

@Injectable()
export class UserVerificationRepository extends AbstractRepository<UserVerificationDocument> {
  protected readonly logger = new Logger(UserVerificationRepository.name);

  constructor(
    @InjectModel(UserVerificationDocument.name)
    UserVerificationModel: Model<UserVerificationDocument>,
  ) {
    super(UserVerificationModel);
  }

  async getUserVerification({ code }) {
    const getUserVerificationById = await this.model.findOne({ code }).exec();

    if (!getUserVerificationById) {
      throw new Error('User Verification Detail not found');
    }

    return getUserVerificationById;
  }
}
