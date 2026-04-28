import { Module } from '@nestjs/common';
import { DatabaseModule, GuestReferredUserSchema, GuestReferedUserDocument } from '@app/common';

import { GuestReferService } from './guestRefer.service';
import { GuestReferRespository } from './guestRefer.repository';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      { name: GuestReferedUserDocument.name, schema: GuestReferredUserSchema },
    ]),
  ],
  providers: [GuestReferService, GuestReferRespository],
  exports: [GuestReferService],
})
export class GuestReferUserModule {}
