
import { Controller, Get, Body, Put, UseGuards, Query, Post } from '@nestjs/common';
import { ApiBody, ApiTags } from '@nestjs/swagger';
import { PasscodeAuthGuard } from '@app/common';

import { CommissionService } from './commission.service';
import { UpdateCommissionValues } from './dto/updateCommission.dto';
import { GetCommissionDto } from './dto/getCommission.dto';
import { CreateCommissionValues } from './dto/addCommission.dto';
import { MessagePattern } from '@nestjs/microservices';
@ApiTags('Commission')
@Controller('commission')
export class CommissionController {
  constructor(private readonly masterCommissionService: CommissionService) {}

  @ApiBody({ type: CreateCommissionValues })
  @Post('/create')
  @UseGuards(PasscodeAuthGuard)
  async addCommission(createCommissionValues: CreateCommissionValues) {
    return await this.masterCommissionService.addCommission(createCommissionValues);
  }

  @ApiBody({ type: UpdateCommissionValues })
  @Put('/update')
  @UseGuards(PasscodeAuthGuard)
  async updateCommission(@Body() updateCommissionValues: UpdateCommissionValues) {
    return await this.masterCommissionService.updateCommission(updateCommissionValues);
  }

  @Get('')
  @UseGuards(PasscodeAuthGuard)
  async getCommission(@Query() getCommissionDto: GetCommissionDto) {
    return await this.masterCommissionService.getCommission(getCommissionDto);
  }

  @MessagePattern('getMasterCommissions')
  async getMasterCommission() {
    return await this.masterCommissionService.getAllCommission();
  }
}
