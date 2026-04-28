import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AbstractRepository, UserAcceptedAgreementDocument } from '@app/common';
import { UserAcceptedDto } from './dto/userAcceptedDto.dto';

@Injectable()
export class UserAcceptedAgreemenRespository extends AbstractRepository<UserAcceptedAgreementDocument> {
  protected readonly logger = new Logger(UserAcceptedAgreemenRespository.name);

  constructor(
    @InjectModel(UserAcceptedAgreementDocument.name)
    UserAcceptedAgreemenModel: Model<UserAcceptedAgreementDocument>,
  ) {
    super(UserAcceptedAgreemenModel);
  }

  async userAcceptedCreate(userAcceptedDto: UserAcceptedDto) {
    return await this.model.create(userAcceptedDto);
  }

  async getAll() {
    return await this.model.find();
  }
}
