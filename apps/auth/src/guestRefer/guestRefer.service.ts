import { Injectable } from '@nestjs/common';
import { GuestReferRespository } from './guestRefer.repository';
import { CreateGuestReferredDto } from './dto/guestRefer.dto';

@Injectable()
export class GuestReferService {
  constructor(private readonly guestReferRespository: GuestReferRespository) {}

  async createGuestRefer(createGuestReferredDto: CreateGuestReferredDto) {
    await this.guestReferRespository.create(createGuestReferredDto);
  }

  async getguestReferralCode(referredUser: string) {
    return await this.guestReferRespository.findOne({ referredUser: referredUser });
  }
}
