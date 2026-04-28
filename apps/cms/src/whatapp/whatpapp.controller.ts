import { Controller, Put, Get, Body, UseGuards, Param } from '@nestjs/common';

import { PasscodeAuthGuard, AdminAuthGuard } from '@app/common';
import { ApiParam, ApiTags } from '@nestjs/swagger';

import { UpdateWhatappContent } from './dto/updateWhatappDto.dto';
import { WhatappContentService } from './whatapp.service';

@ApiTags('whatapp')
@Controller('whatapp')
export class WhatappContentControllers {
  constructor(private readonly whatappContentService: WhatappContentService) {}

  @Put('update')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async update(@Body() updateWhatappContent: UpdateWhatappContent) {
    return this.whatappContentService.update(updateWhatappContent);
  }

  @Get('/:code')
  @ApiParam({ type: String, name: 'code' })
  async getWhatsappByCode(@Param('code') code: string) {
    return await this.whatappContentService.getWhatsappByCode(code);
  }

  @Get()
  async get() {
    return this.whatappContentService.getAll();
  }
}
