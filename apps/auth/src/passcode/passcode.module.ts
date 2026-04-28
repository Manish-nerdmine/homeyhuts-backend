import { Module } from '@nestjs/common';
import {
  DatabaseModule,
  PermissionDocument,
  PermissionSchema,
  PermissionTypeDocument,
  PermissionTypeSchema,
  UserPasscodeDocument,
} from '@app/common';
import { PasscodeService } from './passcode.service';
import { PasscodeRepository } from './passcode.repository';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([{ name: UserPasscodeDocument.name, schema: UserPasscodeDocument }]),
    DatabaseModule.forFeature([
      {
        name: PermissionTypeDocument.name,
        schema: PermissionTypeSchema,
      },
    ]),
    DatabaseModule.forFeature([
      {
        name: PermissionDocument.name,
        schema: PermissionSchema,
      },
    ]),
  ],
  providers: [PasscodeService, PasscodeRepository],
  exports: [PasscodeService],
})
export class PasscodeModule {}
