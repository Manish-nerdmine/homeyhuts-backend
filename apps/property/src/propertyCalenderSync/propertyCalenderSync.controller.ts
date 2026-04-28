import { ApiBody, ApiParam } from '@nestjs/swagger';
import { CurrentUser, PasscodeAuthGuard, UserDocument } from '@app/common';
import { PropertyCalenderSyncService } from './propertyCalenderSync.service';
import { Controller, Post, Get, Body, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Types } from 'mongoose';

import { PropertyCalenderSyncDto } from './dto/propertyCalenderSync.dto';
import { GetPropertyCalenderDto } from './dto/getpropertyCalender.dto';
@ApiTags('Property Calender Sync')
@Controller('property-calender-sync')
export class PropertyCalenderSyncController {
  constructor(private readonly propertyCalenderSyncService: PropertyCalenderSyncService) {}

  @ApiBody({ type: PropertyCalenderSyncDto })
  @Post()
  async importExternalCalendars(@Body() propertyCalenderSyncDto: PropertyCalenderSyncDto) {
    try {
      const result =
        await this.propertyCalenderSyncService.addCanlenderSync(propertyCalenderSyncDto);
      return result;
    } catch (error) {
      throw error; // Automatically handled by NestJS error filters
    }
  }

  @Get('/other-ota-list')
  async getOtherOtaList() {
    return await this.propertyCalenderSyncService.getOtherOtaList();
  }

  @ApiParam({ type: String, name: '_id' })
  @Get('/refresh/:_id')
  async refershPropertyCalender(@Param() getPropertyCalenderDto: GetPropertyCalenderDto) {
    try {
      const result =
        await this.propertyCalenderSyncService.calenderSyncGetById(getPropertyCalenderDto);
      return result;
    } catch (error) {
      throw error; // Automatically handled by NestJS error filters
    }
  }

  @ApiParam({ type: String, name: '_id' })
  @Get('/disconected/:_id')
  async calenderSyncDisconected(@Param() getPropertyCalenderDto: GetPropertyCalenderDto) {
    try {
      const result =
        await this.propertyCalenderSyncService.getCalenderDisconnected(getPropertyCalenderDto);
      return result;
    } catch (error) {
      throw error; // Automatically handled by NestJS error filters
    }
  }

  @ApiParam({ type: String, name: 'propertyId' })
  @Get('/list/:propertyId')
  async getCalenderSyncList(@Param('propertyId') propertyId: number) {
    try {
      const result = await this.propertyCalenderSyncService.getPropertyBySerialId(
        new Types.ObjectId(propertyId),
      );
      return result;
    } catch (error) {
      throw error; // Automatically handled by NestJS error filters
    }
  }
}
