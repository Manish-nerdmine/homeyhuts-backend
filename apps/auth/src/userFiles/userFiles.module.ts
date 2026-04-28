import { Module } from '@nestjs/common';
import { UserFilesService } from './userFiles.service';
import { DatabaseModule, UserDocument, UserSchema } from '@app/common';
import { UserFilesDocument, UserFilesSchema } from '@app/common/models/userFiles.schema';
import { UserFilesRepository } from './userFiles.repository';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      {
        name: UserFilesDocument.name,
        schema: UserFilesSchema,
      },
    ]),
    DatabaseModule.forFeature([
      {
        name: UserDocument.name,
        schema: UserSchema,
      },
    ]),
  ],
  providers: [UserFilesService, UserFilesRepository],
  exports: [UserFilesService],
})
export class UserFilesModule {}
