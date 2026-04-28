import { Module } from '@nestjs/common';
import {
  DatabaseModule,
  HostUserDocument,
  HostUserSchema,
  RequestContextModule,
  RequestContextService,
  BookingEngineAuthGuard,
} from '@app/common';

import { HostUserController } from './hostUser.controller';
import { HostUserService } from './hostUser.service';
import { HostUserRepository } from './hostUser.repository';
import { UserModule } from '../users/users.module';
import { UserSubTypeModule } from '../userSubType/userSubType.module';
import { CompanyModule } from '../company/company.module';
import { HostUserAdminController } from './hostUser.admin.controller';
import { UserBankModule } from '../userBank/userBank.module';


@Module({
  imports: [
   UserModule,
    UserSubTypeModule,
    DatabaseModule,
    DatabaseModule.forFeature([{ name: HostUserDocument.name, schema: HostUserSchema }]),
    CompanyModule,
    UserBankModule
  ],
  controllers: [HostUserController, HostUserAdminController],
  providers: [HostUserService, HostUserRepository, RequestContextService, BookingEngineAuthGuard],
  exports: [HostUserService, HostUserRepository, RequestContextService, UserBankModule],
})
export class HostUserModule {}
