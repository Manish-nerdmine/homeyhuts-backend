import { Reflector } from '@nestjs/core';
import { NOTIFICATIONS_SERVICE, emailTemplates } from '@app/common';
import { Injectable, Inject } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';

import { CreateContactDto } from './dto/contact.dto';
import { ContactRepository } from './contact.repository';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class ContactServices {
  constructor(
    private readonly contactRepository: ContactRepository,
    private readonly configService: ConfigService,
    @Inject(NOTIFICATIONS_SERVICE) private readonly notificationService: ClientProxy,
    private readonly reflector: Reflector,
  ) {}

  async createContactUs(createContactDto: CreateContactDto) {
    const createContactUs = await this.contactRepository.create(createContactDto);
    if (createContactUs) {
      this.notificationService.emit('notify_email', {
        email: `${this.configService.get('ADMIN_EMAIL')}`,
        data: {
          fullName: `${createContactUs?.firstName} ${createContactUs?.lastName}`,
          email: createContactUs?.email,
          phoneNumber: createContactUs?.phone,
          message: createContactUs?.message,
        },
        templateName: emailTemplates.contactUsAdminEmail.name,
        subject: emailTemplates.contactUsAdminEmail.subject,
      });
    }
    return createContactUs;
  }
}
