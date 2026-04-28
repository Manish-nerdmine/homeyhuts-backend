import { Module } from '@nestjs/common';
import {
  DatabaseModule,
  UserAcceptedAgreementDocument,
  UserAcceptedAgreementSchema,
} from '@app/common';
import { UserAcceptedAgreemenRespository } from './userAcceptedAgreement.respository';
import { UserAcceptedAgreementService } from './userAcceptedAgreement.service';
import { UserAcceptedAgreementController } from './userAcceptedAgreement.controller';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      {
        name: UserAcceptedAgreementDocument.name,
        schema: UserAcceptedAgreementSchema,
      },
    ]),
  ],
  controllers: [UserAcceptedAgreementController],
  providers: [UserAcceptedAgreementService, UserAcceptedAgreemenRespository],
  exports: [UserAcceptedAgreementService],
})
export class UserAcceptedAgreement {}
