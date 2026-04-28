import { Injectable } from '@nestjs/common';

import { PasscodeRepository } from './passcode.repository';
import { Types } from 'mongoose';

@Injectable()
export class PasscodeService {
  constructor(private readonly passcodeRepository: PasscodeRepository) {}

  async create(creatPasscodeDto) {
    return this.passcodeRepository.createPasscode(creatPasscodeDto);
  }

  async getPasscodeUser(passcodeDetailDto) {
    return await this.passcodeRepository.getPasscodeUser(passcodeDetailDto);
  }

  async getPasscodeUserId(passcodeDetailDto) {
    return await this.passcodeRepository.getPasscodeUserId(passcodeDetailDto);
  }

  async checkPasscodeUser(passcodeDetailDto) {
    return await this.passcodeRepository.checkPasscodeUser(passcodeDetailDto);
  }

  async deletePasscode(user: Types.ObjectId, currentPasscode: string) {
    this.passcodeRepository.deletePasscode(user, currentPasscode);
  }

  async deleteAllPasscode(user: Types.ObjectId) {
    this.passcodeRepository.deleteAllPasscode(user);
  }
}
