import { Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import { UserBankRepository } from './userBank.repositoty';

@Injectable()
export class UserBankService {
  constructor(private readonly userBankRepository: UserBankRepository) {}

  async addBankDetails(data: object) {
    return await this.userBankRepository.addBankDetails(data);
  }

  async getBankDetails(user: Types.ObjectId) {
    return await this.userBankRepository.findOne({userId: user});
  }

  async updateBankDetails(user: Types.ObjectId, data: object) {
    return await this.userBankRepository.updateBankDetails(user, data);
  }

  async getUserBankDetails( userId: Types.ObjectId[],selectedAttributes:string) {
    return await this.userBankRepository.find({ userId: { $in: userId } },selectedAttributes);
  }
}
