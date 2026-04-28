import { Module } from '@nestjs/common';
import { DatabaseModule, UserAgreementDocument, UserAgreementSchema } from '@app/common';

import { UserAgreementController } from './userAgreement.controller';
import { UserAgreeementRespository } from './userAgreement.respository';
import { UserAgreementService } from './userAgreement.service';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      {
        name: UserAgreementDocument.name,
        schema: UserAgreementSchema,
      },
    ]),
  ],
  controllers: [UserAgreementController],
  providers: [UserAgreementService, UserAgreeementRespository],
  exports: [UserAgreementService],
})
export class UserAgreement {}
