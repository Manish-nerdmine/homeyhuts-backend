import { Module } from '@nestjs/common';
import {
  UserDocVerificationDocument,
  UserDocVerificationSchema,
} from '@app/common/models/userDocVerification.schema';
import {
  DatabaseModule,
  RequestContextModule,
  UserDocument,
  UserSchema,
  UserSubTypeVerificationDocument,
  UserSubTypeVerificationSchema,
} from '@app/common';
import {
  UserVerificationDocument,
  UserVerificationSchema,
} from '@app/common/models/userVerification.schema';

import { UserDocVerificationService } from './userDocVerification.service';
import { UserDocVerificationRepository } from './userDocVerification.repository';
import { UserDocVerificationController } from './userDocVerification.controller';

import { UsersRepository } from '../users/users.repository';
import { UserVerificationService } from '../userVerification/userVerification.service';
import { UserVerificationRepository } from '../userVerification/userVerification.repository';
import { UserFilesService } from '../userFiles/userFiles.service';
import { UserFilesRepository } from '../userFiles/userFiles.repository';
import { UserFilesDocument, UserFilesSchema } from '@app/common/models/userFiles.schema';
import { UserDocVerificationAdminController } from './userDocVerification.admin.controller';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      { name: UserDocVerificationDocument.name, schema: UserDocVerificationSchema },
    ]),
    DatabaseModule.forFeature([{ name: UserDocument.name, schema: UserSchema }]),
    DatabaseModule.forFeature([
      { name: UserVerificationDocument.name, schema: UserVerificationSchema },
    ]),
    DatabaseModule.forFeature([
      { name: UserSubTypeVerificationDocument.name, schema: UserSubTypeVerificationSchema },
    ]),
    DatabaseModule.forFeature([{ name: UserFilesDocument.name, schema: UserFilesSchema }]),
    RequestContextModule,
  ],
  controllers: [UserDocVerificationController, UserDocVerificationAdminController],
  providers: [
    UserDocVerificationService,
    UsersRepository,
    UserDocVerificationRepository,
    UserVerificationService,
    UserVerificationRepository,
    UserFilesService,
    UserFilesRepository,
  ],
  exports: [UserDocVerificationService],
})
export class UserDocVerificationModule {}
