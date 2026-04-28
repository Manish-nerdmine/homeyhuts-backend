import { Body, Controller, Get, NotFoundException, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { MessagePattern } from '@nestjs/microservices';
import { ApiBody, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';

import { Types } from 'mongoose';
import { GetPropertyListForClusterDto } from '../property/dto/getPropertyListForCluster.dto';
import { PropertyService } from '../property/property.service';
import {
  BulkMultiPropertyBlockDateDto,
  BulkMultiPropertyUnblockDateDto,
} from './dto/bulkMultiPropertyBlockDate.dto';
import { CheckBookingDateDto } from './dto/checkBookingDate.dto';
import { DeleteBookedBlockDateDto } from './dto/deleteBookedBlockDate.dto';
import {
  GetPropertyBlockDateDto,
  GetPropertyBlockDateQueryDto,
  GetPropertyBlockHistoryDto,
} from './dto/getPropertyBlockDate.dto';
import {
  BlockDateReasonUpdateDto,
  CreatePropertyBlockDateDto,
  CreatePropertyBlockDateRangeDto,
  CreatePropertyBulkAvailabilityDto,
  DeletePropertyBlockDateDto,
  DeletePropertyBlockDateRangeDto,
  UpdateBlockDateReasonsByIdDto,
  UpdateBlockDateReasonsDto,
} from './dto/propertyBlockDate.dto';
import { UpdateBookingDateDto } from './dto/updateBookingDate.dto';
import { PropertyBlockDateService } from './propertyBlockDate.service';
import { CurrentUser, PasscodeAuthGuard, UserDocument } from '@app/common';

@ApiTags('Property Block Date')
@Controller('property-block-date')
export class PropertyBlockDateController {
  constructor(
    private readonly propertyBlockDateService: PropertyBlockDateService,
    private readonly propertyService: PropertyService,
  ) { }

  // Static route MUST come before dynamic /:propertySerialId route
  @ApiQuery({ name: 'startDate', type: String, required: true, description: 'Start date for checking block dates', example: '2025-12-11' })
  @ApiQuery({ name: 'endDate', type: String, required: true, description: 'End date for checking block dates', example: '2025-12-15' })
  @ApiQuery({ name: 'propertyId', type: String, required: true, description: 'Property ID to check block dates for' })
  @Get('/check-block-date')
  async checkBlockDateforBooking(@Query() checkBookingDateDto: CheckBookingDateDto) {
    return this.propertyBlockDateService.checkBlockDate(checkBookingDateDto);
  }

  @Get('/check-duplicate-blocks')
  async checkDuplicateBlockDates() {
    return await this.propertyBlockDateService.checkDuplicateBlockDates();
  }

  @ApiBody({ type: BulkMultiPropertyBlockDateDto })
  @UseGuards(PasscodeAuthGuard)
  @Post('/bulk')
  async bulkCreateBlockDate(
    @Body() bulkDto: BulkMultiPropertyBlockDateDto,
    @CurrentUser() user: UserDocument
  ) {
    return await this.propertyBlockDateService.bulkBlockMultipleProperties(bulkDto, user);
  }

  @ApiBody({ type: BulkMultiPropertyUnblockDateDto })
  @UseGuards(PasscodeAuthGuard)
  @Put('/bulk/delete')
  async bulkDeleteBlockDates(
    @Body() bulkDto: BulkMultiPropertyUnblockDateDto,
    @CurrentUser() user: UserDocument
  ) {
    return await this.propertyBlockDateService.bulkUnblockMultipleProperties(bulkDto, user);
  }

  @ApiParam({ type: Number, name: 'propertySerialId' })
  @Get('/:propertySerialId')
  async getPropertyBlockDateList(
    @Param() getPropertyBlockDateDto: GetPropertyBlockDateDto,
    @Query() query: GetPropertyBlockDateQueryDto,
  ) {
    return await this.propertyBlockDateService.getPropertyBlockDates(
      getPropertyBlockDateDto,
      query.year,
    );
  }

  // New UI Change
  @ApiBody({ type: CreatePropertyBlockDateRangeDto })
  @UseGuards(PasscodeAuthGuard)
  @Post()
  async createBlockDate(@Body() createPropertyBlockDateDto: CreatePropertyBlockDateRangeDto, @CurrentUser() user: UserDocument) {
    return await this.propertyBlockDateService.createBlockDateRange(createPropertyBlockDateDto, user);
  }

  @ApiBody({ type: UpdateBlockDateReasonsByIdDto })
  @UseGuards(PasscodeAuthGuard)
  @Put('/update-block-date-reasons')
  async updateBlockDateReasons(@Body() updateBlockDateReasonsDto: UpdateBlockDateReasonsByIdDto, @CurrentUser() user: UserDocument) {
    return await this.propertyBlockDateService.updateBlockDateReasonById(updateBlockDateReasonsDto, user);
  }

  @ApiBody({ type: BlockDateReasonUpdateDto })
  @UseGuards(PasscodeAuthGuard)
  @Put('/block-date-reasons')
  async blockDateReasonUpdate(@Body() updateBlockDateReasonsDto: BlockDateReasonUpdateDto, @CurrentUser() user: UserDocument) {
    return await this.propertyBlockDateService.updateBlockDateReasonBulk(updateBlockDateReasonsDto, user);
  }

  @ApiBody({ type: DeletePropertyBlockDateRangeDto })
  @UseGuards(PasscodeAuthGuard)
  @Put('/delete')
  async deleteBlockDates(@Body() deletePropertyBlockDateRangeDto: DeletePropertyBlockDateRangeDto, @CurrentUser() user: UserDocument) {
    return this.propertyBlockDateService.deleteBlockDateRange(deletePropertyBlockDateRangeDto, user);
  }

  @Get('/block-history/list')
  async listBlockHistory(@Query() getPropertyListForClusterDto: GetPropertyListForClusterDto) {
    return await this.propertyBlockDateService.listBlockHistory(getPropertyListForClusterDto);
  }

  // Moved to top of controller - static routes must come before dynamic routes

  @ApiParam({ type: String, name: 'propertyId' })
  @Get('/block-history/info/:propertyId')
  async getBlockHistory(@Param() GetPropertyBlockHistoryDto: GetPropertyBlockHistoryDto) {
    return await this.propertyBlockDateService.getBlockHistory(
      GetPropertyBlockHistoryDto.propertyId,
    );
  }



  @ApiParam({ type: String, name: 'propertyId' })
  @Post('/full-sync/:propertyId')
  @UseGuards(PasscodeAuthGuard)
  async getBlockDataListforSync(@Param() GetPropertyBlockHistoryDto: GetPropertyBlockHistoryDto) {
    return await this.propertyBlockDateService.getBlockDataListforSync(
      new Types.ObjectId(GetPropertyBlockHistoryDto.propertyId),
    );
  }

  @ApiBody({ type: UpdateBookingDateDto })
  @Post('/block-booking-date-update')
  async updateBookingBlockDateForBooking(@Body() updateBookingDateDto: UpdateBookingDateDto) {
    return await this.propertyBlockDateService.createOtherOtaBookingBlock(updateBookingDateDto);
  }

  @MessagePattern('blockBookingDate')
  async updateBookingBlockDate(@Body() updateBookingDateDto: UpdateBookingDateDto) {
    return await this.propertyBlockDateService.updateBookingBlockDate(updateBookingDateDto);
  }

  @MessagePattern('blockDateForChannelManager')
  async updateBlockDateForChannelManager(@Body() updateBookingDateDto: UpdateBookingDateDto) {
    return await this.propertyBlockDateService.updateBlockDateForChannelManager(
      updateBookingDateDto,
    );
  }

  @MessagePattern('blockOtherOtaBookingDate')
  async updateOtherOtaBookingDate(@Body() updateBookingDateDto: UpdateBookingDateDto) {
    return await this.propertyBlockDateService.createOtherOtaBookingBlock(updateBookingDateDto);
  }

  @MessagePattern('unBlockOtherOtaBookingDate')
  async unBlockDateForChannex(@Body() deletePropertyBlockDateDto: DeletePropertyBlockDateDto) {
    // return await this.propertyBlockDateService.deleteBlockDateForChannex(
    //   deletePropertyBlockDateDto,
    // );

    const { dates, propertyId } = deletePropertyBlockDateDto;
    const continuousDateRanges = this.getContinuousDateRanges(dates);
    console.log("deletePropertyBlockDateDto:", deletePropertyBlockDateDto, "continuousDateRanges:", continuousDateRanges);  
    // skipClusterValidation=true: this is a system operation from the channel manager.
    // The child's block belongs to the same booking being modified, so the cluster
    // validation (which would block unblocking if children have active blocks) must be skipped.
    return await this.propertyBlockDateService.deleteBlockDateRange({ dates: continuousDateRanges, propertyId }, undefined, true);
  }

  @MessagePattern('checkBlockedDate')
  async checkBlockDate(@Body() checkBookingDateDto: CheckBookingDateDto) {
    return await this.propertyBlockDateService.checkBlockDate(checkBookingDateDto);
  }

  @MessagePattern('checkBlockedDateExcludingBooking')
  async checkBlockDateExcludingBooking(@Body() data: {
    startDate: Date;
    endDate: Date;
    propertyId: Types.ObjectId;
    excludeBookingId: Types.ObjectId;
  }) {
    return await this.propertyBlockDateService.checkBlockDateExcludingBooking(data);
  }

  @MessagePattern('checkClusterBookingBlock')
  async checkClusterBookingBlock(@Body() data: { propertyId: string; startDate: string; endDate: string }) {
    return await this.propertyBlockDateService.checkClusterHasBookingBlock(data);
  }

  @MessagePattern('deleteCancelledBlockDate')
  async deleteBookedBlockDate(@Body() deleteBookedBlockDateDto: DeleteBookedBlockDateDto) {
    return await this.propertyBlockDateService.deleteBookedBlockDate(deleteBookedBlockDateDto);
  }

  @MessagePattern('getPropertyBlockDate')
  async getBlockDate(@Body() propertyId: Types.ObjectId) {
    return await this.propertyBlockDateService.getBlockDateList(propertyId);
  }

  @MessagePattern('getBlockDatesForDashboard')
  async getBlockDatesForDashboard(
    @Body() data: {
      fromDate: string;
      toDate: string;
      propertyIds?: Types.ObjectId[];
      blockType?: string;
    },
  ) {
    return await this.propertyBlockDateService.getBlockDatesForDashboard(
      data.fromDate,
      data.toDate,
      data.propertyIds,
      data.blockType,
    );
  }

  @MessagePattern('createBulkAvailability')
  async createPropertyBulkBlock(
    @Body() createPropertyBlockDateDto: CreatePropertyBulkAvailabilityDto,
  ) {
    // return await this.propertyBlockDateService.createBulkBlockDateForNextPax(
    //   createPropertyBlockDateDto,
    // );

    const property = await this.propertyService.findOneProperty(
      createPropertyBlockDateDto.propertyId,
    );
    if (!property) {
      throw new NotFoundException('Property not found');
    }

    return await this.propertyBlockDateService.createBlockDateRange({
      propertySerialId: property.propertySerialId,
      propertyId: new Types.ObjectId(createPropertyBlockDateDto.propertyId),
      dates: this.getContinuousDateRanges(createPropertyBlockDateDto.dates),
      blockType: createPropertyBlockDateDto.blockType,
      reason: createPropertyBlockDateDto.reason,
    });

    // return await this.propertyBlockDateService.createBlockDate(
    //   { propertySerialId: property.propertySerialId, ...createPropertyBlockDateDto },
    // );
  }

  @MessagePattern('deleteBulkAvailability')
  async deletePropertyBulkBlock(@Body() deletePropertyBlockDateDto: DeletePropertyBlockDateDto) {
    console.log("deletePropertyBlockDateDto:", deletePropertyBlockDateDto, this.getContinuousDateRanges(deletePropertyBlockDateDto.dates));
    return await this.propertyBlockDateService.deleteBlockDateRange({ ...deletePropertyBlockDateDto, dates: this.getContinuousDateRanges(deletePropertyBlockDateDto.dates) });
  }

  @MessagePattern('deleteBookingBlockDate')
  async deleteBlockDateForBooking(@Body() deletePropertyBlockDateDto: DeletePropertyBlockDateDto) {
    return await this.propertyBlockDateService.deleteBlockDates(
      {
        dates: this.getContinuousDateRanges(deletePropertyBlockDateDto.dates)?.[0],
        propertyId: deletePropertyBlockDateDto.propertyId,
      },
    );
  }

  @MessagePattern('deleteReservedBookingBlockDate')
  async deleteBlockDateForReservedBooking(
    @Body() DeleteBookedBlockDateDto: DeleteBookedBlockDateDto,
  ) {
    return await this.propertyBlockDateService.deleteReservedBlockDates(DeleteBookedBlockDateDto);
  }

  @MessagePattern('changeBlockStatus')
  async changeBlockStatus(@Body() bookingId: Types.ObjectId) {
    return await this.propertyBlockDateService.changeblockStatus(bookingId);
  }

  @MessagePattern('updateBlockDateBlockType')
  async updateBlockDateBlockType(@Body() data: any) {
    return await this.propertyBlockDateService.updateBlockDateBlockType(data);
  }

  @MessagePattern('removeOtaBookingBlock')
  async removeOtaBookingBlock(@Body() data: { propertyId: string; bookingId: string }) {
    return await this.propertyBlockDateService.removeOtaBookingBlock(data);
  }

  @MessagePattern('reopenChannelInventory')
  async reopenChannelInventory(@Body() data: {
    propertyId: string;
    dates: string[];
    excludeChannels?: string[];
    availability: number;
  }) {
    return await this.propertyBlockDateService.reopenChannelInventory(data);
  }

  @MessagePattern('updateInventory')
  async updateInventory(@Body() data: {
    propertyId: string;
    dates: string[];
    availability: number;
  }) {
    return await this.propertyBlockDateService.updateInventory(data);
  }

  @MessagePattern('applyStopSell')
  async applyStopSell(@Body() data: {
    propertyId: string;
    dates: string[];
    channel: string;
  }) {
    return await this.propertyBlockDateService.applyStopSell(data);
  }

  @MessagePattern('removeChannelStopSell')
  async removeChannelStopSell(@Body() data: {
    propertyId: string;
    dates: string[];
    channel: string;
  }) {
    return await this.propertyBlockDateService.removeChannelStopSell(data);
  }

  getContinuousDateRanges(dates: (Date | string)[]): [Date, Date][] {
    if (dates.length === 0) return [];

    // Sort dates in ascending order and normalize to midnight UTC
    const sortedDates = [...dates]
      .map(date => {
        const d = typeof date === 'string' ? new Date(date) : date;
        // Use local date components but create UTC date to prevent timezone shift
        return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
      })
      .sort((a, b) => a.getTime() - b.getTime());

    // Remove duplicates
    const uniqueDates = sortedDates.filter((date, index) =>
      index === 0 || date.getTime() !== sortedDates[index - 1].getTime()
    );

    if (uniqueDates.length === 0) return [];

    const ranges = [];
    let startDate = uniqueDates[0];
    let endDate = uniqueDates[0];

    for (let i = 1; i < uniqueDates.length; i++) {
      const currentDate = uniqueDates[i];
      const previousDate = uniqueDates[i - 1];

      // Check if current date is exactly one day after previous
      const oneDayInMs = 24 * 60 * 60 * 1000;
      if (currentDate.getTime() - previousDate.getTime() === oneDayInMs) {
        endDate = currentDate; // Extend the range
      } else {
        // End current range and start new one
        ranges.push([new Date(startDate), new Date(endDate)]);
        startDate = currentDate;
        endDate = currentDate;
      }
    }

    // Add the last range
    ranges.push([new Date(startDate), new Date(endDate)]);

    return ranges;
  }
}
