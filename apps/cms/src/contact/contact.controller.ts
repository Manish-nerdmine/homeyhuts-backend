import { Controller, Post, Get, Body } from '@nestjs/common';

import { ApiTags } from '@nestjs/swagger';

import { ContactDto } from './dto/contact.dto';
import { ContactService } from './contact.service';

@ApiTags('Contact')
@Controller('contact')
export class ContactControllers {
  constructor(private readonly contactService: ContactService) {}

  @Post()
  async create(@Body() contactDto: ContactDto) {
    return this.contactService.create(contactDto);
  }

  @Get()
  async get() {
    return this.contactService.getAll();
  }
}
