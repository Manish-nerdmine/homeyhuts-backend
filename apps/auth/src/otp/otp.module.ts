import { forwardRef, Module } from '@nestjs/common';
import {
  DatabaseModule,
  GuestReferedUserDocument,
  GuestReferredUserSchema,
  GuestUserDocument,
  GuestUserSchema,
  OtpDocument,
  OtpSchema,
  RequestContextService,
  UserDocument,
  UserPasscodeDocument,
  UserPasscodeSchema,
  UserSchema,
  UserSubTypeDocument,
  UserSubTypeSchema,
  UserTokenDocument,
  UserTokenSchema,
} from '@app/common';
import { OtpRespository } from './otp.repository';
import { OtpService } from './otp.service';
import { OtpController } from './otp.controller';
import { UsersService } from '../users/users.service';
import { UsersRepository } from '../users/users.repository';
import { GuestUserService } from '../guestUser/guestUser.service';
import { UserTokenService } from '../userToken/userToken.service';
import { UserSubTypeService } from '../userSubType/userSubType.service';
import { GuestReferService } from '../guestRefer/guestRefer.service';
import { PasscodeService } from '../passcode/passcode.service';
import { UserFilesService } from '../userFiles/userFiles.service';
import { GuestUserRepository } from '../guestUser/guestUser.repository';
import { UserTokenRespository } from '../userToken/userToken.respository';
import { UserSubTypeRespository } from '../userSubType/userSubType.respository';
import { GuestReferRespository } from '../guestRefer/guestRefer.repository';
import { PasscodeRepository } from '../passcode/passcode.repository';
import { UserFilesRepository } from '../userFiles/userFiles.repository';
import { PasscodeDocument, PasscodeSchema } from '@app/common/models/passcode.schema';
import { UserFilesDocument, UserFilesSchema } from '@app/common/models/userFiles.schema';
import { UserModule } from '../users/users.module';
@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([{ name: OtpDocument.name, schema: OtpSchema }]),
    DatabaseModule.forFeature([{ name: UserDocument.name, schema: UserSchema }]),
    DatabaseModule.forFeature([{ name: GuestUserDocument.name, schema: GuestUserSchema }]),
    DatabaseModule.forFeature([{ name: UserTokenDocument.name, schema: UserTokenSchema }]),
    DatabaseModule.forFeature([{ name: UserSubTypeDocument.name, schema: UserSubTypeSchema }]),
    DatabaseModule.forFeature([
      { name: GuestReferedUserDocument.name, schema: GuestReferredUserSchema },
    ]),
    DatabaseModule.forFeature([{ name: PasscodeDocument.name, schema: PasscodeSchema }]),
    DatabaseModule.forFeature([{ name: UserPasscodeDocument.name, schema: UserPasscodeSchema }]),
    DatabaseModule.forFeature([{ name: UserFilesDocument.name, schema: UserFilesSchema }]),
    forwardRef(() => UserModule),
  ],
  controllers: [OtpController],
  providers: [
    OtpService,
    OtpRespository,
    GuestUserService,
    GuestUserRepository,
    UserTokenService,
    UserTokenRespository,
    UserSubTypeService,
    UserSubTypeRespository,
    GuestReferService,
    GuestReferRespository,
    PasscodeService,
    PasscodeRepository,
    UserFilesService,
    UserFilesRepository,
    RequestContextService,
  ],
  exports: [OtpService],
})
export class OtpModule {}
