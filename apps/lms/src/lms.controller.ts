import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { LmsService } from './lms.service';
import { ApiBody, ApiTags } from '@nestjs/swagger';
import { CurrentUser, PasscodeAuthGuard, UserDocument } from '@app/common';
import { CreateSubscriptionDto } from './dto/createSubscription.dto';
import { GetSubscriptionAmountDto } from './dto/getSubscriptionAmount.dto';
import { ExtendLiveSupportDate, PreferredLanguage } from './dto/extendLiveSupportDate.dto';
import { GetSubscriptionsDto } from './dto/getSubscriptions.dto';
import { GetSubscriptionTransactionsDto } from './dto/getSubscriptionTransactions.dto';
import { MessagePattern } from '@nestjs/microservices';
import { Types } from 'mongoose';

@ApiTags('Lms')
@Controller('')
export class LmsController {
  constructor(private readonly lmsService: LmsService) {}

  @Post('/create-subscription')
  @UseGuards(PasscodeAuthGuard)
  @ApiBody({ type: CreateSubscriptionDto })
  async createSubscription(
    @CurrentUser() user: UserDocument,
    @Body() createSubscriptionDto: CreateSubscriptionDto,
  ) {
    return await this.lmsService.createSubscription(user, createSubscriptionDto);
  }

  @Post('/extend-live-support-date')
  @ApiBody({ type: ExtendLiveSupportDate })
  @UseGuards(PasscodeAuthGuard)
  async extendLiveSupportDate(
    @CurrentUser() user: UserDocument,
    @Body() extendLiveSupportDateDto: ExtendLiveSupportDate,
  ) {
    if (!user.isAdmin) {
      throw new UnauthorizedException();
    }

    return await this.lmsService.extendLiveSupportDate({
      subscriptionId: extendLiveSupportDateDto.subscriptionId,
      toDate: extendLiveSupportDateDto.toDate,
    });
  }

  @Post('/change-preferred-lang')
  @ApiBody({ type: PreferredLanguage })
  @UseGuards(PasscodeAuthGuard)
  async changePreferredLanguage(
    @CurrentUser() user: UserDocument,
    @Body() preferredLanguageDto: PreferredLanguage,
  ) {
    if (!user.isAdmin) {
      throw new UnauthorizedException();
    }

    return await this.lmsService.changePreferredLanguage(preferredLanguageDto);
  }

  @Get('/subscription/amount')
  async getSubscriptionAmount(@Query() getSubscriptionAmountDto: GetSubscriptionAmountDto) {
    return await this.lmsService.getSubscriptionAmount(getSubscriptionAmountDto);
  }

  @Get('/subscription/user')
  @UseGuards(PasscodeAuthGuard)
  async getSubscriptionDetail(@CurrentUser() user: UserDocument) {
    return await this.lmsService.getSubscriptionDetail(user);
  }

  @Get('/subscription/transaction-list')
  @UseGuards(PasscodeAuthGuard)
  async getSubscriptionTransactions(
    @CurrentUser() user: UserDocument,
    @Query() getSubscriptionTransactionsDto: GetSubscriptionTransactionsDto,
  ) {
    return await this.lmsService.getSubscriptionTransactions(user, getSubscriptionTransactionsDto);
  }

  @Get('/subscriptions')
  @UseGuards(PasscodeAuthGuard)
  async getAllSubscriptions(
    @CurrentUser() user: UserDocument,
    @Query() getSubscriptionsDto: GetSubscriptionsDto,
  ) {
    if (!user.isAdmin) {
      throw new UnauthorizedException();
    }

    return await this.lmsService.getAllSubscriptions(getSubscriptionsDto);
  }

  @MessagePattern('checkSubscription')
  async getUserSubscription(user) {
    return await this.lmsService.checkUserSubscription(user);
  }
}
