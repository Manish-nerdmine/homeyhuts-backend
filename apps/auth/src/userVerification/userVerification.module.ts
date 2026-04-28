import { Module } from '@nestjs/common';

import { UserVerificationService } from './userVerification.service';
import { DatabaseModule, UserVerificationDocument, UserVerificationSchema } from '@app/common';
import { UserVerificationRepository } from './userVerification.repository';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      {
        name: UserVerificationDocument.name,
        schema: UserVerificationSchema,
      },
    ]),
  ],
  providers: [UserVerificationService, UserVerificationRepository],
  exports: [UserVerificationService],
})
export class UserVerificationModule {}
