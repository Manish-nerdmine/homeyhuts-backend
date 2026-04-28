import { ApiTags } from '@nestjs/swagger';
import { Controller, Get, Post, Query, UseGuards, Body } from '@nestjs/common';
import { AdminAuthGuard, BookingEngineAuthGuard, PasscodeAuthGuard, Permissions } from '@app/common';

import { GetHostUserListDto } from './dto/getHostUserList.dto';
import { AddBankDetailsAdminDto } from './dto/addBankAdminDto.dto';
import { PropertyOwnerListDto } from './dto/propertyOwnerList.dto';
import { HostUserService } from './hostUser.service';

@ApiTags('Host User')
@Controller('host-user')
export class HostUserAdminController {
  constructor(private readonly hostUserService: HostUserService) {}

  @Post('host-bank-detail-admin')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  @Permissions('hostBankDetail:create')
  async addHostBankDetailsAdmin(@Body() addBankAdminDetailsDto: AddBankDetailsAdminDto) {
    return this.hostUserService.addHostBankDetail(
      addBankAdminDetailsDto,
      addBankAdminDetailsDto?.userId,
    );
  }

  @Get('property-owner-list')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  @Permissions('propertyOwnerList:read')
  async getHostandPropertyOwnerList(@Query() propertyOwnerListDto: PropertyOwnerListDto) {
    return this.hostUserService.getHostandPropertyOwnerList(propertyOwnerListDto);
  }

  @Get()
 // @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  @Permissions('hostUser:read')
  async getHostUserList(@Query() getHostUserListDto: GetHostUserListDto) {
    return this.hostUserService.getHostUserList(getHostUserListDto);
  }

  /**
   * Get hosts list for booking engine CMS dropdown
   * Uses API key authentication via x-booking-engine-key header
   */
  @ApiTags('Booking Engine')
  @Get('booking-engine/hosts')
  @UseGuards(BookingEngineAuthGuard)
  async getBookingEngineHosts(@Query() getHostUserListDto: GetHostUserListDto) {
    return this.hostUserService.getHostUserList(getHostUserListDto);
  }
}
