import { forwardRef, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import {
  AdminUserDocument,
  AdminUserSchema,
  DatabaseModule,
  GuestUserDocument,
  GuestUserSchema,
  HostUserDocument,
  HostUserSchema,
  OtpDocument,
  OtpSchema,
  PermissionDocument,
  PermissionSchema,
  PermissionTypeDocument,
  PermissionTypeSchema,
  RequestContextModule,
  UserDocument,
  UserSchema,
  UserSubTypeDocument,
  UserSubTypeSchema,
  UserTokenDocument,
  UserTokenSchema,
  UserTypeDocument,
  UserTypeSchema,
} from '@app/common';

import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { UsersRepository } from './users.repository';
import { PasscodeModule } from '../passcode/passcode.module';
import { GuestUserModule } from '../guestUser/guestUser.module';
import { GuestUserService } from '../guestUser/guestUser.service';
import { GuestUserRepository } from '../guestUser/guestUser.repository';
import { UserTokenRespository } from '../userToken/userToken.respository';
import { UserTokenService } from '../userToken/userToken.service';
import { UserTokenModule } from '../userToken/userToken.module';
import { UserBankModule } from '../userBank/userBank.module';
import { UserSubTypeModule } from '../userSubType/userSubType.module';
import { UserSubTypeService } from '../userSubType/userSubType.service';
import { UserSubTypeRespository } from '../userSubType/userSubType.respository';
import { GuestReferUserModule } from '../guestRefer/guestRefer.module';
import { UserFilesService } from '../userFiles/userFiles.service';
import { UserFilesRepository } from '../userFiles/userFiles.repository';
import { UserFilesModule } from '../userFiles/userFiles.module';
import { UserFilesDocument, UserFilesSchema } from '@app/common/models/userFiles.schema';
import { OtpService } from '../otp/otp.service';
import { OtpRespository } from '../otp/otp.repository';
import { UsersAdminController } from './users.admin.controller';
import { OtpModule } from '../otp/otp.module';
import { CompanyDocument, CompanySchema } from '@app/common/models/company.schema';
import { AdminUserService } from '../adminUser/adminUser.service';
import { AdminUserRepository } from '../adminUser/adminUser.repository';
import { CompanyService } from '../company/company.service';
import { CompanyRespository } from '../company/company.repository';
import { HostUserService } from '../hostUser/hostUser.service';
import { HostUserRepository } from '../hostUser/hostUser.repository';

@Module({
  imports: [
    PasscodeModule,
    DatabaseModule,
    DatabaseModule.forFeature([{ name: UserDocument.name, schema: UserSchema }]),
    DatabaseModule.forFeature([{ name: UserSubTypeDocument.name, schema: UserSubTypeSchema }]),
    DatabaseModule.forFeature([{ name: UserTypeDocument.name, schema: UserTypeSchema }]),
    DatabaseModule.forFeature([{ name: GuestUserDocument.name, schema: GuestUserSchema }]),
    DatabaseModule.forFeature([{ name: UserTokenDocument.name, schema: UserTokenSchema }]),
    DatabaseModule.forFeature([{ name: UserFilesDocument.name, schema: UserFilesSchema }]),
    DatabaseModule.forFeature([
      { name: PermissionTypeDocument.name, schema: PermissionTypeSchema },
    ]),
    DatabaseModule.forFeature([{ name: PermissionDocument.name, schema: PermissionSchema }]),
    DatabaseModule.forFeature([{ name: OtpDocument.name, schema: OtpSchema }]),
    GuestUserModule,
    UserTokenModule,
    UserSubTypeModule,
    GuestReferUserModule,
    UserFilesModule,
    RequestContextModule,
    UserBankModule,
    forwardRef(() => OtpModule),
    DatabaseModule.forFeature([{ name: AdminUserDocument.name, schema: AdminUserSchema }]),
    DatabaseModule.forFeature([{ name: CompanyDocument.name, schema: CompanySchema }]),
    DatabaseModule.forFeature([{ name: HostUserDocument.name, schema: HostUserSchema }]),
    ThrottlerModule.forRoot({
      throttlers: [
        {
          ttl: 60000,
          limit: 1000,
        },
      ],
    }),
  ],
  controllers: [UsersAdminController, UsersController],
  providers: [
    UsersService,
    UsersRepository,
    GuestUserService,
    GuestUserRepository,
    UserTokenService,
    UserTokenRespository,
    UserSubTypeService,
    UserSubTypeRespository,
    UserFilesService,
    UserFilesRepository,
    AdminUserService,
    AdminUserRepository,
    CompanyService,
    CompanyRespository,
    HostUserService,
    HostUserRepository,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
  exports: [
    UsersService,
    UsersRepository,
    GuestUserService,
    GuestUserRepository,
    UserTokenService,
    UserTokenRespository,
    UserSubTypeService,
    UserSubTypeRespository,
    GuestReferUserModule,
    PasscodeModule,
    UserBankModule,
  ],
})
export class UserModule {}
