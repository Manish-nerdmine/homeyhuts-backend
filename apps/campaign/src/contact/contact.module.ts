import { Module } from '@nestjs/common';
import { DatabaseModule } from '@app/common';
import { ContactController } from './contact.controller';
import { ContactRepository } from './contact.repository';
import { ContactServices } from './contact.services';
import { ContactDocument, ContactSchema } from '../models/index';
@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([{ name: ContactDocument.name, schema: ContactSchema }]),
  ],
  controllers: [ContactController],
  providers: [ContactServices, ContactRepository],
  exports: [ContactServices],
})
export class ContactModule {}
