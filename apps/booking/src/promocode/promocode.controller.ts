import { Controller, Get, Post, Body, Param, UseGuards, Delete, Query } from '@nestjs/common';

import { PromocodeService } from './promocode.service';
import { CreatePromocodeDto } from './dto/createPromoCode.dto';
import { Types } from 'mongoose';
import { ApiBody, ApiParam, ApiTags } from '@nestjs/swagger';
import { PasscodeAuthGuard } from '@app/common';
import { GetPromoDetailDto } from './dto/getPromoDetail.dto';
import { CheckPromoCodeDto } from './dto/checkPromoCode.dto';
import { MessagePattern } from '@nestjs/microservices';

@ApiTags('Promo')
@Controller('promocode')
export class PromocodeController {
  constructor(private readonly promocodeService: PromocodeService) {}

  @ApiBody({ type: CreatePromocodeDto })
  @UseGuards(PasscodeAuthGuard)
  @Post('/create')
  async createPromoCode(@Body() createPromocodeDto: CreatePromocodeDto) {
    return await this.promocodeService.createPromoCode(createPromocodeDto);
  }

  @ApiBody({ type: CheckPromoCodeDto })
  @Post('/check-code')
  async checkPromoCode(@Body() checkPromoCodeDto: CheckPromoCodeDto) {
    return await this.promocodeService.checkPromoCode(checkPromoCodeDto);
  }

  @UseGuards(PasscodeAuthGuard)
  @ApiParam({ type: String, name: '_id' })
  @Delete('/delete/:_id')
  async deletePromoCode(@Param('_id') _id: Types.ObjectId) {
    return await this.promocodeService.deletePromoCode(_id);
  }

  @UseGuards(PasscodeAuthGuard)
  @Get()
  async getAllPromoCode(@Query() getPromoDetailDto: GetPromoDetailDto) {
    return await this.promocodeService.getAllPromoCode(getPromoDetailDto);
  }

  @MessagePattern('getPromoCode')
  async getPromoCode(code: string) {
    return await this.promocodeService.getPromoCode(code);
  }
}
