import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { MessagePattern } from '@nestjs/microservices';
import { ApiBody, ApiParam, ApiTags } from '@nestjs/swagger';
import { Types } from 'mongoose';
import { PasscodeAuthGuard, UserDocument, CurrentUser } from '@app/common';

import { CreateManagingPriceDto } from './dto/createManagePrice.dto';
import {
  CreatePropertyManagePriceDto,
  UpdatePriceByPercentageDto,
} from './dto/createPropertyManagePrice.dto';
import { GetPropertyManagePriceDto } from './dto/getPropertyManagePrice.dto';
import { PropertyManagePriceService } from './propertyManagePrice.service';

@ApiTags('Property Manage Price')
@Controller('property-manage-price')
export class PropertyManagePriceController {
  constructor(private readonly propertyManagePriceService: PropertyManagePriceService) { }
  @ApiParam({ type: Number, name: 'propertySerialId' })
  @Get('/check-sync/:propertySerialId')
  async checkPriceSyncWithChannex(
    @Param('propertySerialId') propertySerialId: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    return await this.propertyManagePriceService.checkAndSyncPriceWithChannex(
      Number(propertySerialId),
      fromDate,
      toDate,
    );
  }

  @ApiParam({ type: Number, name: 'propertySerialId' })
  @Get('/:propertySerialId')
  async getPropertyManagePrice(@Param() getPropertyManagePriceDto: GetPropertyManagePriceDto) {
    return await this.propertyManagePriceService.getPropertyManagePrice(getPropertyManagePriceDto);
  }

  @MessagePattern('getPropertyPrices')
  async getPropertyPriceInfo(propertyId: Types.ObjectId) {
    return await this.propertyManagePriceService.getPropertyPriceInfo(propertyId);
  }

  // TODO:  FIX update method to update price from channex to db(property docs)
  @MessagePattern('createManagePriceForCM')
  async createManagePrice(createManagePriceDto: CreateManagingPriceDto) {
    return await this.propertyManagePriceService.createManagingPriceChannex(createManagePriceDto);
  }

  @MessagePattern('updateBasePrice')
  async updateBasePrice(data: { propertyId: string, price: number }) {
    return await this.propertyManagePriceService.updateBasePrice(data.propertyId, data.price);
  }

  @MessagePattern('createManagingPrice')
  async createManagingPrice(@Body() createManagePriceDto: CreateManagingPriceDto) {
    return await this.propertyManagePriceService.createManagingPrice(createManagePriceDto);
  }

  // New UI Changes
  @ApiBody({ type: CreatePropertyManagePriceDto })

  @UseGuards(PasscodeAuthGuard)
  @Post()
  async createPropertyManagePrice(
    @Body() createPropertyManagePriceDto: CreatePropertyManagePriceDto,
    @CurrentUser() user: UserDocument
  ) {
    return await this.propertyManagePriceService.createManagePricing(createPropertyManagePriceDto, user);
  }

  @MessagePattern('createManagePricing')
  async createManagePricing(@Body() createPropertyManagePriceDto: CreatePropertyManagePriceDto) {
    return await this.propertyManagePriceService.createManagePricing(createPropertyManagePriceDto);
  }

  // TODO:  FIX update method to update price from channex to db(property docs) FOR SCHEMA OPTIMIZATION
  @ApiBody({ type: UpdatePriceByPercentageDto })
  @UseGuards(PasscodeAuthGuard)
  @Post('/by-percentage')
  async updatePriceByPercentage(@Body() updatePriceByPercentageDto: UpdatePriceByPercentageDto, @CurrentUser() user: UserDocument) {
    return await this.propertyManagePriceService.updatePriceByPercentage(
      updatePriceByPercentageDto,
      user
    );
  }
}
