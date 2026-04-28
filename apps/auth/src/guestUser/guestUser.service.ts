import { Injectable } from '@nestjs/common';
import { Types } from 'mongoose';

import { CreateGuestUserDto } from './dto/createGuestUser.dto';
import { GuestUserRepository } from './guestUser.repository';
import { GuestUserDocument } from '@app/common';

@Injectable()
export class GuestUserService {
  constructor(private readonly guestUserRepository: GuestUserRepository) {}

  createGuestUser(createGuestuser: CreateGuestUserDto) {
    return this.guestUserRepository.create(createGuestuser);
  }

  async getguestReferralCode(guestReferralCode: string) {
    return this.guestUserRepository.findOne({ guestReferralCode: guestReferralCode });
  }

  async getReferalByUser(user: Types.ObjectId) {
    return await this.guestUserRepository.findOne({ user: user });
  }

  async updateGuestUser(_id: Types.ObjectId, data: Partial<GuestUserDocument>) {
    return await this.guestUserRepository.updateGuestUser(_id, data);
  }
}
