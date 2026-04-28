import { Injectable, BadRequestException } from '@nestjs/common';
import { Types } from 'mongoose';
import { sendResponse } from '@app/common';
import { UserAgreeementRespository } from './userAgreement.respository';
import { UserAgreementDto } from './dto/userAgreementDto.dto';
import { UpdateUserAgreementDto } from './dto/updateUserAgreementDto.dto';
import { GetSearchByTitle } from './dto/getUserAgreementDto.dto';

@Injectable()
export class UserAgreementService {
  constructor(private readonly userAgreeemrntRespository: UserAgreeementRespository) {}

  async create(userAgreementDto: UserAgreementDto) {
    const userAgreementCode = await this.userAgreeemrntRespository.getByCode(userAgreementDto.code);
    if (userAgreementCode) {
      throw new BadRequestException('Code is already exits');
    }
    const userAgreement = await this.userAgreeemrntRespository.create(userAgreementDto);
    return sendResponse('', userAgreement);
  }

  async getAll(getSearchByTitle: GetSearchByTitle) {
    const userAgreement = await this.userAgreeemrntRespository.getAll(getSearchByTitle);
    return sendResponse('', userAgreement);
  }

  async getById(_id: Types.ObjectId) {
    const userAgreement = await this.userAgreeemrntRespository.getById(_id);
    return sendResponse('', userAgreement);
  }

  async getByCode(code: string) {
    const userAgreement = await this.userAgreeemrntRespository.getByCode(code);
    return sendResponse(' ', userAgreement);
  }

  async delete(_id: Types.ObjectId) {
    await this.userAgreeemrntRespository.findOneAndDelete({ _id });
    return sendResponse('');
  }

  async updateuserAgreement(_id: Types.ObjectId, updateUserAgreementDto: UpdateUserAgreementDto) {
    const userAgreement = await this.userAgreeemrntRespository.updateUserAgreement(
      _id,
      updateUserAgreementDto,
    );
    return sendResponse('', userAgreement);
  }

  async getByTitle(getSearchByTitle: GetSearchByTitle) {
    const userAgreement = await this.userAgreeemrntRespository.getByTitle(getSearchByTitle);
    return sendResponse('', userAgreement);
  }
}
