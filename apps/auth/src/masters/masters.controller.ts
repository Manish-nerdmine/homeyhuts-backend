import { Types } from 'mongoose';
import { ApiTags } from '@nestjs/swagger';
import { PasscodeAuthGuard } from '@app/common';
import { MessagePattern } from '@nestjs/microservices';
import { Controller, Get, Query, UseGuards } from '@nestjs/common';

import { GetStateListDto } from './dto/getStateList.dto';
import { MastersService } from './masters.service';
import { GetPropertyStateListDto } from './dto/getPropertyStateList.dto';

@ApiTags('Masters')
@Controller('masters')
export class MastersController {
  constructor(private readonly mastersService: MastersService) {}

  @Get('country')
  getCountryList() {
    return this.mastersService.getCountryList();
  }

  @Get('state')
  async getStateList(@Query() getStateListDto: GetStateListDto) {
    const result = await this.mastersService.getStateList(getStateListDto);
    return result;
  }

  @Get('property/states')
  @UseGuards(PasscodeAuthGuard)
  getPropertyStateList(@Query() getPropertyStateListDto: GetPropertyStateListDto) {
    return this.mastersService.getPropertyStateList(getPropertyStateListDto);
  }

  @MessagePattern('getAllStateCitiesList')
  async getAllStateList(stateId: Types.ObjectId[]) {
    return await this.mastersService.getAllStateList(stateId);
  }

  @MessagePattern('getCountryState')
  async getCountryStateInfo(stateId: Types.ObjectId) {
    return await this.mastersService.getCountryStateInfo(stateId);
  }
}
