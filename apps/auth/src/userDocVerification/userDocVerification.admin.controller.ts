import { Controller, Post, Body, UseGuards, Get, Param, Put } from '@nestjs/common';
import { AdminAuthGuard, PasscodeAuthGuard, Permissions } from '@app/common';
import { ApiBody, ApiParam, ApiTags } from '@nestjs/swagger';

import { UserDocVerificationService } from './userDocVerification.service';
import { GetAadharDetailDto } from './dto/getAadharDetail.dto';
import { CreateUserDocVerificationFileDto } from './dto/createUserDocVerificationFiles.dto';
import { UpdateUserVerificationDto } from './dto/updateUserVerification.dto';

@ApiTags('User Document Verification')
@Controller('user-verification')
export class UserDocVerificationAdminController {
  constructor(private readonly userDocVerificationService: UserDocVerificationService) {}

  @ApiBody({ type: CreateUserDocVerificationFileDto })
  @Post('submit-verification-admin')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  @Permissions('userDocVerification:create')
  async saveFilesAdmin(@Body() createUserDocVerificationFileDto: CreateUserDocVerificationFileDto) {
    return this.userDocVerificationService.saveFiles(createUserDocVerificationFileDto);
  }

  @ApiBody({ type: UpdateUserVerificationDto })
  @Put('change-account-verification-status')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  @Permissions('userDocVerification:update')
  async updateUserVerification(@Body() updateUserVerificationDto: UpdateUserVerificationDto) {
    return this.userDocVerificationService.updateUserVerification(updateUserVerificationDto);
  }

  @ApiParam({ type: String, name: 'userId' })
  @Get('aadhar-detail/:userId')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  @Permissions('userDocVerification:read')
  async getAadharDetail(@Param() getAadharDetailDto: GetAadharDetailDto) {
    return this.userDocVerificationService.getAadharDetail(getAadharDetailDto);
  }
}
