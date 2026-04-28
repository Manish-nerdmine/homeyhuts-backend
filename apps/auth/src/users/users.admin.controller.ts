import { ApiBody, ApiTags } from '@nestjs/swagger';
import { PasscodeAuthGuard, AdminAuthGuard, Permissions } from '@app/common';
import { Controller, Post, Get, Body, Query, UseGuards } from '@nestjs/common';

import { UsersService } from './users.service';

import { GetUserListDto, GetUserVerificationListDto } from './dto';
import { CheckEmailforVerification } from './dto/checkEmailVerifications.dto';

@ApiTags('Users')
@Controller('users')
export class UsersAdminController {
  constructor(private readonly usersService: UsersService) {}

  @ApiBody({ type: CheckEmailforVerification })
  @Post('check-email-verification-status-admin')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  @Permissions('userEmailVerificationStatus:update')
  async checkEmailVerificationStatusAdmin(
    @Body() checkEmailforVerification: CheckEmailforVerification,
  ) {
    return this.usersService.checkEmailforVerification(
      checkEmailforVerification.email,
      checkEmailforVerification._id,
    );
  }

  @Get('verification-user-list')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  @Permissions('userVerificationList:read')
  async getVerificationUserList(@Query() getUserVerificationListDto: GetUserVerificationListDto) {
    return this.usersService.getVerificationUserList(getUserVerificationListDto);
  }

  @Get('user-profile-list')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  @Permissions('userProfileList:read')
  async getUserProfileList(@Query() getUserListDto: GetUserListDto) {
    return this.usersService.getUserProfileList(getUserListDto);
  }
}
