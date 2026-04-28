import {
  AdminUserDocument,
  AdminUserSchema,
  DatabaseModule,
  UserDocument,
  UserSchema,
  RequestContextModule,
  RequestContextService,
} from '@app/common';
import { Module } from '@nestjs/common';
import { UserFilesDocument, UserFilesSchema } from '@app/common/models/userFiles.schema';

import { AdminUserController } from './adminUser.controller';
import { AdminUserService } from './adminUser.service';
import { AdminUserRepository } from './adminUser.repository';

import { OtpModule } from '../otp/otp.module';
import { UserModule } from '../users/users.module';
import { CompanyModule } from '../company/company.module';
import { HostUserModule } from '../hostUser/hostUser.module';
import { UsersService } from '../users/users.service';
import { UsersRepository } from '../users/users.repository';
import { UserSubTypeModule } from '../userSubType/userSubType.module';
import { UserFilesService } from '../userFiles/userFiles.service';
import { UserFilesRepository } from '../userFiles/userFiles.repository';
import { UserSubTypeService } from '../userSubType/userSubType.service';
import { PropertyOwnerUserModule } from '../propertyOwnerUser/propertyOwnerUser.module';
import { PropertyOwnerUserService } from '../propertyOwnerUser/propertyOwnerUser.service';

@Module({
  imports: [
    UserModule,
    UserSubTypeModule,
    CompanyModule,
    HostUserModule,
    DatabaseModule,
    DatabaseModule.forFeature([
      {
        name: AdminUserDocument.name,
        schema: AdminUserSchema,
      },
    ]),
    DatabaseModule.forFeature([
      {
        name: UserDocument.name,
        schema: UserSchema,
      },
    ]),
    DatabaseModule.forFeature([
      {
        name: UserFilesDocument.name,
        schema: UserFilesSchema,
      },
    ]),
    OtpModule,
    PropertyOwnerUserModule,
    RequestContextModule,
  ],
  controllers: [AdminUserController],
  providers: [
    AdminUserService,
    AdminUserRepository,
    UsersService,
    UsersRepository,
    UserFilesService,
    UserFilesRepository,
    UserSubTypeService,
    PropertyOwnerUserService,
    RequestContextService,
  ],
  exports: [AdminUserService, UserModule, HostUserModule],
})
export class AdminUserModule {}
