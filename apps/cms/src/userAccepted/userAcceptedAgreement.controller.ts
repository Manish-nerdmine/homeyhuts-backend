import { Controller, Post, Body } from '@nestjs/common';

import { ApiTags } from '@nestjs/swagger';

import { UserAcceptedAgreementService } from './userAcceptedAgreement.service';
import { UserAcceptedDto } from './dto/userAcceptedDto.dto';

@ApiTags('User-Accepted')
@Controller('User-Accepted')
export class UserAcceptedAgreementController {
  constructor(private readonly userAcceptedAgreementService: UserAcceptedAgreementService) {}

  @Post()
  async create(@Body() userAcceptedDto: UserAcceptedDto) {
    return this.userAcceptedAgreementService.create(userAcceptedDto);
  }
}
