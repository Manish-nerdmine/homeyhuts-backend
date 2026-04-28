import { Module } from '@nestjs/common';
import {
DatabaseModule,
UserBankDetailsDocument,
UserBankDetailsSchema
} from '@app/common';
import { UserBankRepository } from './userBank.repositoty';
import { UserBankService } from './userBank.service';

@Module({
    imports: [
      DatabaseModule,
      DatabaseModule.forFeature([{ name: UserBankDetailsDocument.name, schema: UserBankDetailsSchema }]),
    ],
    providers: [UserBankRepository, UserBankService],
    exports: [UserBankService],
  })
  export class UserBankModule {}
  