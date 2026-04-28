import { ApiBody, ApiParam, ApiTags } from '@nestjs/swagger';
import { Controller, Get, Post, Body, Param, UseGuards } from '@nestjs/common';

import { PropertyRequestInfoService } from './propertyRequestInfo.service';
import { PropertyVerificationReasonDto } from './dto/createPropertyRequestInfo.dto';
import { GetPropertyVerificationReasonDto } from './dto/getPropertyRequestInfo.dto';
import { MessageToHostDto } from './dto/createMessageToHost.dto';
import { AdminAuthGuard, CurrentUser, PasscodeAuthGuard, UserDocument } from '@app/common';

@ApiTags('Admin Verification Reason')
@Controller('verification-reason')
export class PropertyRequestInfoController {
  constructor(private readonly propertyRequestInfoService: PropertyRequestInfoService) {}

  @ApiBody({ type: PropertyVerificationReasonDto })
  @Post()
  async propertyVerificationReason(
    @Body() propertyVerificationReasonDto: PropertyVerificationReasonDto,
  ) {
    return await this.propertyRequestInfoService.propertyVerificationReason(
      propertyVerificationReasonDto,
    );
  }

  @ApiBody({ type: MessageToHostDto })
  @Post('/message-to-host')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async messageToHost(
    @CurrentUser() user: UserDocument,
    @Body() messageToHostDto: MessageToHostDto,
  ) {
    return await this.propertyRequestInfoService.messageToHost(messageToHostDto, user);
  }

  @ApiParam({ type: Number, name: 'propertySerialId' })
  @Get('/:propertySerialId')
  async getVerificationRequestInfo(
    @Param() getPropertyVerificationReasonDto: GetPropertyVerificationReasonDto,
  ) {
    return await this.propertyRequestInfoService.getVerificationRequestInfo(
      getPropertyVerificationReasonDto,
    );
  }
}
