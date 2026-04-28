import { Model, Types } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { Injectable, Logger } from '@nestjs/common';
import { AbstractRepository, VerificationTypeCode } from '@app/common';
import { UserDocVerificationDocument } from '@app/common/models/userDocVerification.schema';

import { UserVerificationService } from '../userVerification/userVerification.service';

import { GetAadharDetailDto } from './dto/getAadharDetail.dto';

@Injectable()
export class UserDocVerificationRepository extends AbstractRepository<UserDocVerificationDocument> {
  protected readonly logger = new Logger(UserDocVerificationRepository.name);

  constructor(
    @InjectModel(UserDocVerificationDocument.name)
    UserDocVerificationModel: Model<UserDocVerificationDocument>,
    private readonly userVerificationService: UserVerificationService,
  ) {
    super(UserDocVerificationModel);
  }

  async createAadharDetail(userId: Types.ObjectId, createAadharDetail) {
    const getUserVerificationDetail = await this.userVerificationService.findOne({
      code: VerificationTypeCode.AADHAR,
    });

    const aadharInformation = {
      userVerification: getUserVerificationDetail._id,
      dataCollected: createAadharDetail,
      user: userId,
    };

    return await this.model.create(aadharInformation);
  }

  async getAadharDetail(getAadharDetailDto: GetAadharDetailDto) {
    const getAadharInformation = await this.model
      .findOne({ user: getAadharDetailDto.userId })
      .select([
        'dataCollected.data.full_name',
        'dataCollected.data.dob',
        'dataCollected.data.gender',
        'dataCollected.data.mobile_hash',
        'dataCollected.data.email_hash',
        'dataCollected.data.address',
        'dataCollected.data.profile_image',
        'dataCollected.data.aadhaar_number',
      ])
      .exec();

    return getAadharInformation as any;
  }
}
