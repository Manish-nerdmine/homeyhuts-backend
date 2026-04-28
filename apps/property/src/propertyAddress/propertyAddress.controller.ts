import { PasscodeAuthGuard } from '@app/common';
import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBody, ApiParam, ApiTags } from '@nestjs/swagger';

import { GetPropertyAddressDto } from './dto/getPropertyAddress.dto';
import { PropertyAddressDto } from './dto/propertyAddress.dto';
import { PropertyAddressService } from './propertyAddress.service';

@ApiTags('Property Address')
@Controller('property-address')
export class PropertyAddressController {
  constructor(private readonly propertyAddressService: PropertyAddressService) { }

  @ApiBody({ type: PropertyAddressDto })
  @Post()
  @UseGuards(PasscodeAuthGuard)
  async createAndUpdateAddress(@Body() propertyAddressDto: PropertyAddressDto): Promise<any> {
    return await this.propertyAddressService.createAndUpdateAddress(propertyAddressDto);
  }

  @Get('/chat-bot/state-city-list')
  async getPropertyChatBotStateCityList() {
    return await this.propertyAddressService.getPropertyChatbotStateCityList();
  }

  @Get('/city-list')
  async getPropertyStateCityList() {
    return await this.propertyAddressService.getPropertyStateCityList();
  }

  @ApiParam({ type: Number, name: 'propertySerialId' })
  @Get('/:propertySerialId')
  async getAddress(@Param() getPropertyAddressDto: GetPropertyAddressDto) {
    return await this.propertyAddressService.getPropertyAddress(getPropertyAddressDto);
  }
}
