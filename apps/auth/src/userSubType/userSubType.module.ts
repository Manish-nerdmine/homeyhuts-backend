import { Module } from '@nestjs/common';
import {
  DatabaseModule,
  UserSubTypeDocument,
  UserSubTypeSchema,
  UserTypeDocument,
  UserTypeSchema,
} from '@app/common';
import { UserSubTypeController } from './userSubType.controller';
import { UserSubTypeRespository } from './userSubType.respository';
import { UserSubTypeService } from './userSubType.service';
import { PasscodeModule } from '../passcode/passcode.module';
import { UserSubTypeAdminController } from './userSubType.admin.controller';
@Module({
  imports: [
    PasscodeModule,
    DatabaseModule,
    DatabaseModule.forFeature([{ name: UserSubTypeDocument.name, schema: UserSubTypeSchema }]),
    DatabaseModule.forFeature([{ name: UserTypeDocument.name, schema: UserTypeSchema }]),
  ],
  controllers: [UserSubTypeController, UserSubTypeAdminController],
  providers: [UserSubTypeService, UserSubTypeRespository],
  exports: [UserSubTypeService],
})
export class UserSubTypeModule {}
