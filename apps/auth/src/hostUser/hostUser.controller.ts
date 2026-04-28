import { ApiTags, ApiParam } from '@nestjs/swagger';
import { Controller, Get, Post, UseGuards, Body, Param } from '@nestjs/common';
import { CurrentUser, PasscodeAuthGuard, UserDocument } from '@app/common';

import { AddBankDetailsDto } from './dto/addBankDto.dto';
import { GetUserIdDto } from './dto/getUserBankDto';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { HostUserService } from './hostUser.service';
import { Types } from 'mongoose';

@ApiTags('Host User')
@Controller('host-user')
export class HostUserController {
  constructor(private readonly hostUserService: HostUserService) { }

  @Post('host-bank-detail')
  @UseGuards(PasscodeAuthGuard)
  async addHostBankDetails(
    @CurrentUser() user: UserDocument,
    @Body() addBankDetailsDto: AddBankDetailsDto,
  ) {
    return this.hostUserService.addHostBankDetail(addBankDetailsDto, user?._id);
  }

  @ApiParam({ type: String, name: '_id' })
  @Get('/get-bank-detail/:_id')
  @UseGuards(PasscodeAuthGuard)
  async getBankdetail(@Param() getUserIdDto: GetUserIdDto) {
    return await this.hostUserService.getHostDetail(getUserIdDto?._id);
  }

  @MessagePattern('get-host-user-details')
  async getHostUserDetails(@Payload() hostId: Types.ObjectId) {
    return await this.hostUserService.getHostUserDetails(hostId);
  }

  @MessagePattern('get-host-by-user')
  async getHostByUserId(user: Types.ObjectId) {
    return await this.hostUserService.getHostByUserId(user);
  }

  @MessagePattern('get-host-user-with-host-id')
  async getUserWithHostId(@Payload() hostId: Types.ObjectId) {
    return await this.hostUserService.getUserWithHostId(hostId);
  }

  @MessagePattern('update-host-user')
  async updateHostUser(@Payload() data: { _id: Types.ObjectId, planType: string }) {
    await this.hostUserService.createHost(data._id, false, data.planType)
    return { message: "Added" }
  }

  @MessagePattern('create-host-user')
  async createHostUser(@Payload() data: { userId: Types.ObjectId, planType: string }) {
    return await this.hostUserService.createHost(data.userId, false, data.planType)
  }

  @MessagePattern('get-host-user-with-bank')
  async getUserWithBank(@Payload() hostId: Types.ObjectId) {
    console.log('hostId', hostId);
    return await this.hostUserService.getUserWithBank(hostId);
  }

  @MessagePattern('update-host-subscription-status')
  async updateHostSubscriptionStatus(
    @Payload() data: { hostId: Types.ObjectId; subscriptionStatus: string },
  ) {
    return await this.hostUserService.updateHostSubscriptionStatus(
      data.hostId,
      data.subscriptionStatus,
    );
  }

  @MessagePattern('get-host-users-bank-details')
  async findHostUserBankDetails(
    @Payload() payload: { hostUserIds: Types.ObjectId[]; selectedAttributes: string },
  ) {
    const result = await this.hostUserService.findHostUserBankDetails(payload);
    return result;
  }
}
