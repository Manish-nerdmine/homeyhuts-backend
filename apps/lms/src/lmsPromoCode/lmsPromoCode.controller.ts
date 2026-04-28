import { Types } from 'mongoose';
import { PasscodeAuthGuard } from '@app/common';
import { MessagePattern } from '@nestjs/microservices';
import { ApiBody, ApiParam, ApiTags } from '@nestjs/swagger';
import { Controller, Get, Post, Body, Param, UseGuards, Delete, Query } from '@nestjs/common';

import { CreateLmsPromocodeDto } from './dto/createLmsPromoCode.dto';
import { GetLmsPromoDetailDto } from './dto/getLmsPromoDetail.dto';
import { CheckLmsPromoCodeDto } from './dto/checkLmsPromoCode.dto';

import { LmsPromocodeService } from './lmsPromoCode.service';

@ApiTags('Promo')
@Controller('promocode')
export class LmsPromocodeController {
  constructor(private readonly lmsPromocodeService: LmsPromocodeService) {}

  @ApiBody({ type: CreateLmsPromocodeDto })
  @UseGuards(PasscodeAuthGuard)
  @Post('/create')
  async createLmsPromoCode(@Body() createLmsPromocodeDto: CreateLmsPromocodeDto) {
    return await this.lmsPromocodeService.createLmsPromoCode(createLmsPromocodeDto);
  }

  @ApiBody({ type: CheckLmsPromoCodeDto })
  @Post('/check-code')
  async checkLmsPromoCode(@Body() checkLmsPromoCodeDto: CheckLmsPromoCodeDto) {
    return await this.lmsPromocodeService.checkLmsPromoCode(checkLmsPromoCodeDto);
  }

  @UseGuards(PasscodeAuthGuard)
  @ApiParam({ type: String, name: '_id' })
  @Delete('/delete/:_id')
  async deleteLmsPromoCode(@Param('_id') _id: Types.ObjectId) {
    return await this.lmsPromocodeService.deleteLmsPromoCode(_id);
  }

  @UseGuards(PasscodeAuthGuard)
  @Get()
  async getAllLmsPromoCode(@Query() getLmsPromoDetailDto: GetLmsPromoDetailDto) {
    return await this.lmsPromocodeService.getAllLmsPromoCode(getLmsPromoDetailDto);
  }

  @MessagePattern('getLmsPromoCode')
  async getPromoCodeLms(code: string) {
    return await this.lmsPromocodeService.getPromoCodeLms(code);
  }
}
