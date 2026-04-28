import { Module } from '@nestjs/common';
import { DatabaseModule, GuestUserDocument, GuestUserSchema } from '@app/common';

import { GuestUserService } from './guestUser.service';
import { GuestUserRepository } from './guestUser.repository';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([{ name: GuestUserDocument.name, schema: GuestUserSchema }]),
  ],
  providers: [GuestUserService, GuestUserRepository],
  exports: [GuestUserService],
})
export class GuestUserModule {}
