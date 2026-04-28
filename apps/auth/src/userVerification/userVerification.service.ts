import { Injectable } from '@nestjs/common';

import { UserVerificationRepository } from './userVerification.repository';

@Injectable()
export class UserVerificationService {
  constructor(private readonly userVerificationRepository: UserVerificationRepository) {}

  findOne({ code }) {
    return this.userVerificationRepository.getUserVerification({ code });
  }
}
