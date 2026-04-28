import { Module } from '@nestjs/common';
import { DatabaseModule, ContectDocument, ContactSchema } from '@app/common';

import { ContactService } from './contact.service';
import { ContactRespository } from './contact.respository';
import { ContactControllers } from './contact.controller';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      {
        name: ContectDocument.name,
        schema: ContactSchema,
      },
    ]),
  ],
  controllers: [ContactControllers],
  providers: [ContactService, ContactRespository],
  exports: [ContactService],
})
export class ContactModule {}
