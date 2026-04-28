import { Controller, Post, Body } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ContactServices } from './contact.services';
import { CreateContactDto } from './dto/contact.dto';

@ApiTags('Contact')
@Controller('contact')
export class ContactController {
  constructor(private readonly contactServices: ContactServices) {}
  @Post()
  async createContactUs(@Body() createContactDto: CreateContactDto) {
    return await this.contactServices.createContactUs(createContactDto);
  }
}
