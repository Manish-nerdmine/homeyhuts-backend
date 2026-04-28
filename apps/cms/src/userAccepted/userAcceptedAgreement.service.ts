import { Injectable } from '@nestjs/common';
import { sendResponse } from '@app/common';
import { UserAcceptedDto } from './dto/userAcceptedDto.dto';
import { UserAcceptedAgreemenRespository } from './userAcceptedAgreement.respository';

@Injectable()
export class UserAcceptedAgreementService {
  constructor(private readonly userAcceptedAgreemenRespository: UserAcceptedAgreemenRespository) {}

  async create(userAcceptedDto: UserAcceptedDto) {
    await this.userAcceptedAgreemenRespository.create(userAcceptedDto);
  }

  async getAll() {
    const userAgreement = await this.userAcceptedAgreemenRespository.getAll();
    sendResponse('userAgreement', userAgreement);
  }
}
