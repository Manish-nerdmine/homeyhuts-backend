import { CurrentUser, PasscodeAuthGuard, UserDocument } from '@app/common';
import { Body, Controller, Delete, Get, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { MessagePattern } from '@nestjs/microservices';
import { ApiParam, ApiTags } from '@nestjs/swagger';
import { Types } from 'mongoose';
import { ChannelManagerService } from './channelManager.service';
import { AddFullSyncLogsDto, ConnectChannelDto } from './dto/connectChannel.dto';
import {
  AvailabilityDto,
  UpdateAvailabilityDto,
  UpdateRateByPercentageDto,
} from './dto/createAndUpdateAvailability.dto';
import { UpdateBulkRatesDto, UpdateRatesDto } from './dto/createAndUpdateRates.dto';
import { CreateChildPropertyDto } from './dto/createChildProperty.dto';
import { PropertyTitleDto } from './dto/createProperty.dto';
import { CreateAndUpdateRatePlanDto } from './dto/createPropertyRatePlan.dto';
import {
  GetPropertyRateInvenotryDto,
  GetPropertyRestrictionsDto,
} from './dto/getAvailabilityandRate.dto';
import { PaginationDto } from './dto/pagination.dto';
import { PropertyListDto } from './dto/propertyList.dto';
import { UpdateManagePriceRatesDto } from './dto/updateManagePriceRates.dto';

const V1_APIS = 'v1';
@ApiTags('ChannelManagerX')
@Controller('')
export class ChannelManagerController {
  constructor(private readonly channelManagerService: ChannelManagerService) { }

  // Get Property List
  @Get(`${V1_APIS}/get-property-list`)
  async GetPropertyList(@Query() propertyListDto: PropertyListDto) {
    return await this.channelManagerService.getPropertyList(propertyListDto);
  }

  @Get(`${V1_APIS}/get-property-list-v2`)
  @UseGuards(PasscodeAuthGuard)
  async GetPropertyListV2(
    @Query() propertyListDto: PropertyListDto,
    @CurrentUser() user: UserDocument,
  ) {
    return await this.channelManagerService.getPropertyListV2(propertyListDto, user);
  }

  @Get(`${V1_APIS}/get-connected-property-list`)
  async GetConnectedPropertyList(@Query() propertyListDto: PropertyListDto) {
    return await this.channelManagerService.getConnectedPropertyList(propertyListDto);
  }

  // for rebuild

  // Get Property By Id
  @Get(`${V1_APIS}/get-property-info/:propertyId`)
  async GetPropertyById(@Param('propertyId') propertyId: string) {
    return await this.channelManagerService.getPropertyById(propertyId);
  }

  //Get Property By HHPropertyId
  @Get(`${V1_APIS}/get-property-hhpropertyId/:hhpropertyId`)
  async PropertyUsingHHPropertyId(@Param('hhpropertyId') hhpropertyId: string) {
    return await this.channelManagerService.getPropertyByHHPropertyId(hhpropertyId);
  }

  // Get Rate Plan
  @Get(`${V1_APIS}/get-rate-plan/:roomId`)
  async GetPropertyRatePlan(@Param('roomId') roomId: string) {
    return await this.channelManagerService.getRatePlanByRoomId(roomId);
  }

  @Get(`${V1_APIS}/get-room-type-info/:id`)
  async GetPropertyRoomTypeById(@Param('id') id: string) {
    return await this.channelManagerService.getRoomTypeById(id);
  }

  @Get(`${V1_APIS}/get-room-type-hhpropertyId/:hhPropertyId`)
  async GetRoomTypeByHHPropertyId(@Param('hhPropertyId') hhPropertyId: string) {
    return await this.channelManagerService.getRoomTypeByHHPropertyId(hhPropertyId);
  }

  @Get(`${V1_APIS}/get-room-type/:propertyId`)
  async GetPropertyRoomType(@Param('propertyId') propertyId: string) {
    return await this.channelManagerService.getRoomTypeByPropertyId(propertyId);
  }

  @Get(`${V1_APIS}/get-rooms-detail/:propertyId`)
  async GetRoomsDetails(@Param('propertyId') propertyId: string) {
    return await this.channelManagerService.getRoomsDetails(propertyId);
  }

  @Get(`${V1_APIS}/get-property-connected-channels`)
  async GetPropertyConnectedChannels(@Query() paginationDto: PaginationDto) {
    return await this.channelManagerService.getPropertyConnectedChannels(paginationDto);
  }

  @Get(`${V1_APIS}/get-rate/`)
  async GetPropertyRate(@Query() getPropertyRateInvenotryDto: GetPropertyRateInvenotryDto) {
    return await this.channelManagerService.getPropertyRate(getPropertyRateInvenotryDto);
  }

  @Get(`${V1_APIS}/get-Inventory/`)
  async GetPropertyInventory(@Query() getPropertyRateInvenotryDto: GetPropertyRateInvenotryDto) {
    return await this.channelManagerService.getPropertyInventory(getPropertyRateInvenotryDto);
  }

  @Get(`${V1_APIS}/get-full-sync-logs`)
  async GetFullSyncLogs(@Query() addFullSyncLogsDto: AddFullSyncLogsDto) {
    return await this.channelManagerService.getFullSyncLogs(addFullSyncLogsDto);
  }

  @Post(`${V1_APIS}/full-sync-channel`)
  async fullSyncChannel(@Body() addFullSyncLogsDto: AddFullSyncLogsDto) {
    return await this.channelManagerService.fullSyncChannel(addFullSyncLogsDto);
  }

  @Post(`${V1_APIS}/create-property/:propertyId`)
  @ApiParam({ type: String, name: 'propertyId' })
  async createProperty(
    @Param('propertyId') propertyId: Types.ObjectId,
    @Body() propertyTitleDto: PropertyTitleDto,
  ) {
    return await this.channelManagerService.createProperty(propertyId, propertyTitleDto);
  }

  @Post(`${V1_APIS}/create-child-property/`)
  async createChildProperty(@Body() createChildPropertyDto: CreateChildPropertyDto) {
    return await this.channelManagerService.createChildProperty(createChildPropertyDto);
  }

  @Post(`${V1_APIS}/create-rate-plan/`)
  async createPropertyRatePlan(@Body() createRatePlanDto: CreateAndUpdateRatePlanDto) {
    return await this.channelManagerService.createPropertyRatePlan(createRatePlanDto);
  }

  @Put(`${V1_APIS}/update-rate-plan/:id`)
  async updatePropertyRatePlan(
    @Param('id') id: string,
    @Body() updateRatePlanDto: CreateAndUpdateRatePlanDto,
  ) {
    return await this.channelManagerService.updatePropertyRatePlan(id, updateRatePlanDto);
  }

  @Delete(`${V1_APIS}/delete-rate-plan/:id`)
  async deletePropertyRatePlan(@Param('id') id: string) {
    return await this.channelManagerService.deletePropertyRatePlan(id);
  }

  @Post(`${V1_APIS}/connect-channel/`)
  async connectChannel(@Body() connectChannelDto: ConnectChannelDto) {
    return await this.channelManagerService.connectPropertyChannel(connectChannelDto);
  }


  @Post(`${V1_APIS}/create-availability/`)
  async createAvailability(@Body() availabilityDto: AvailabilityDto) {
    return await this.channelManagerService.createAvailabilityInProperty(availabilityDto);
  }

  @Post(`${V1_APIS}/create-bulk-availability/`)
  async createBulkAvailability(@Body() updateAvailabilityDto: UpdateAvailabilityDto) {
    return await this.channelManagerService.createBulkAvailabilityForProperty(updateAvailabilityDto);
  }

  @Post(`${V1_APIS}/create-rate/`)
  async createPricing(@Body() updateRatesDto: UpdateRatesDto) {
    return await this.channelManagerService.createPricing(updateRatesDto);
  }

  @Post(`${V1_APIS}/create-bulk-rate/`)
  async createBulkPricing(@Body() updateBulkRatesDto: UpdateBulkRatesDto) {
    return await this.channelManagerService.updateBulkRate(updateBulkRatesDto);
  }

  @Get(`${V1_APIS}/get-channel-info/:channelId`)
  async GetChannelInfo(@Param('channelId') channelId: string) {
    return await this.channelManagerService.getChannelInfo(channelId);
  }

  @Put(`${V1_APIS}/update-channel-booking-setting/:channelId`)
  async UpdateChannelBookingSetting(@Param('channelId') channelId: string, @Body() data: any) {
    return await this.channelManagerService.updateChannelBookingSetting(channelId, data);
  }

  @Put(`${V1_APIS}/update-channel-price-setting/:channelId`)
  async UpdateChannelPriceSetting(@Param('channelId') channelId: string, @Body() data: any) {
    return await this.channelManagerService.updateChannelPriceSetting(channelId, data);
  }

  @Put(`${V1_APIS}/update-channel-availability-rule/:channelId`)
  async UpdateChannelAvailabilityRule(@Param('channelId') channelId: string, @Body() data: any) {
    return await this.channelManagerService.updateChannelAvailabilityRule(channelId, data);
  }

  @Get(`${V1_APIS}/get-restrictions/`)
  async GetPropertyRestrictions(@Query() getPropertyRestrictionsDto: GetPropertyRestrictionsDto) {
    return await this.channelManagerService.getPropertyRestrictions(getPropertyRestrictionsDto);
  }

  @Post(`${V1_APIS}/update-restrictions/`)
  async UpdatePropertyRestrictions(@Body() updateRatesDto: UpdateRatesDto) {
    return await this.channelManagerService.updateRestrictions(updateRatesDto);
  }

  // Create Availability Changes send to Channex
  @MessagePattern('hhAvailability')
  async createPropertyAvailability(updateAvailabilityDto: UpdateAvailabilityDto) {
    return await this.channelManagerService.createAvailabilityForBlockDate(updateAvailabilityDto);
  }

  @MessagePattern('getChannexPropertyDetail')
  async channexpropertyDetail(hhpropertyId: string) {
    return await this.channelManagerService.getPropertyInfoHHPropertyId(hhpropertyId);
  }

  // TODO: HIGH: Update bulk rate TO accomodate schema changes update price from channex to db(property docs)
  @MessagePattern('updateRateByPercentage')
  async updateRateByPercentage(updateRateByPercentageDto: UpdateRateByPercentageDto[]) {
    return await this.channelManagerService.updateRateByPercentage(updateRateByPercentageDto);
  }

  @MessagePattern('checkBDCRatePlan')
  async checkBDCRatePlan(@Body() data: { propertyId: string }) {
    return await this.channelManagerService.checkBDCRatePlan(data);
  }

  @MessagePattern('applyChannelStopSell')
  async applyChannelStopSell(@Body() data: {
    propertyId: string;
    dates: string[];
    channel: string;
  }) {
    return await this.channelManagerService.applyChannelStopSell(data);
  }

  @MessagePattern('removeChannelStopSellChannex')
  async removeChannelStopSellChannex(@Body() data: {
    propertyId: string;
    dates: string[];
    channel: string;
  }) {
    return await this.channelManagerService.removeChannelStopSell(data);
  }

  @MessagePattern('updateManagePriceRates')
  async updateManagePriceRates(updateManagePriceRatesDto: UpdateManagePriceRatesDto) {
    return await this.channelManagerService.updateManagePriceRates(updateManagePriceRatesDto);
  }

  @MessagePattern('getConnectedPropertiesByHHPropertyIds')
  async getConnectedPropertiesByHHPropertyIds(hhPropertyIds: string[]) {
    return await this.channelManagerService.getConnectedPropertiesByHHPropertyIds(hhPropertyIds);
  }

  @MessagePattern('isPropertyConnectedToChannex')
  async isPropertyConnectedToChannex(hhPropertyId: Types.ObjectId) {
    return await this.channelManagerService.isPropertyConnectedToChannex(hhPropertyId);
  }

  @MessagePattern('getAllConnectedHHPropertyIds')
  async getAllConnectedHHPropertyIds() {
    return await this.channelManagerService.getAllConnectedHHPropertyIds();
  }

  @MessagePattern('deactivate-property')
  async deactivateProperty(hhPropertyId: Types.ObjectId) {
    return await this.channelManagerService.updateDectivateProperty(hhPropertyId);
  }

  @MessagePattern('addFullSyncLogs')
  async addFullSyncLogs(data: any) {
    return await this.channelManagerService.addFullSyncLogs(data.channelId, data.hhPropertyId, data.syncType, data.response, data.request, data.channelName);
  }

  @MessagePattern('createAvailabilityLog')
  async createAvailabilityLog(channexPropertyId: string, hhPropertyId: Types.ObjectId, request: object, response: object) {
    return await this.channelManagerService.createAvailabilityLog(channexPropertyId, hhPropertyId, request, response);
  }

  @MessagePattern('getChannexRatesForSync')
  async getChannexRatesForSync(data: { hhPropertyId: string; fromDate: string; toDate: string }) {
    return await this.channelManagerService.getChannexRatesForSync(data);
  }
}
