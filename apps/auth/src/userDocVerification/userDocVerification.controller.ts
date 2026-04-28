import { Controller, Post, Body, UseGuards, Get, Param } from '@nestjs/common';
import { CurrentUser, PasscodeAuthGuard, UserDocument } from '@app/common';
import { ApiBody, ApiParam, ApiTags } from '@nestjs/swagger';

import { UserDocVerificationService } from './userDocVerification.service';
import { CreateAadharVerificationDto } from './dto/createAadharVerification.dto';
import { CreateAadharSubmitDto } from './dto/createAadharSubmit.dto';
import { CreateUserDocVerificationFileDto } from './dto/createUserDocVerificationFiles.dto';
import { GetVerificationInfoDto } from './dto/getVerificationInfo.dto';

@ApiTags('User Document Verification')
@Controller('user-verification')
export class UserDocVerificationController {
  constructor(private readonly userDocVerificationService: UserDocVerificationService) {}

  @ApiBody({ type: CreateAadharVerificationDto })
  @UseGuards(PasscodeAuthGuard)
  @Post('verify-aadhar')
  async submitAadhaarNumber(@Body() createAadharVerificationDto: CreateAadharVerificationDto) {
    return this.userDocVerificationService.generateOTP(createAadharVerificationDto);
  }

  @ApiBody({ type: CreateAadharSubmitDto })
  @UseGuards(PasscodeAuthGuard)
  @Post('submit-aadhar-otp')
  async submitAadharOtp(
    @CurrentUser() user: UserDocument,
    @Body() createAadharSubmitDto: CreateAadharSubmitDto,
  ) {
    return this.userDocVerificationService.submitOTP(user, createAadharSubmitDto);
  }

  @ApiBody({ type: CreateUserDocVerificationFileDto })
  @UseGuards(PasscodeAuthGuard)
  @Post('submit-verification')
  async saveFiles(@Body() createUserDocVerificationFileDto: CreateUserDocVerificationFileDto) {
    return this.userDocVerificationService.saveFiles(createUserDocVerificationFileDto);
  }

  @Get('verification-info')
  @UseGuards(PasscodeAuthGuard)
  async getVerificationInfo(@CurrentUser() user: UserDocument) {
    return this.userDocVerificationService.getVerificationInfo({ userId: user?._id });
  }

  @ApiParam({ type: String, name: 'userId' })
  @Get('admin-verification-info/:userId')
  @UseGuards(PasscodeAuthGuard)
  async getAdminVerificationInfo(@Param() getUserFilesDto: GetVerificationInfoDto) {
    return this.userDocVerificationService.getVerificationInfo(getUserFilesDto);
  }
}
