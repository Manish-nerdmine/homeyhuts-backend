import { ApiTags } from '@nestjs/swagger';
import { Controller, Post, Body, UseGuards } from '@nestjs/common';
import { RazorpayEvent } from 'apps/booking/src/webHook/razorpayEvent.contracts';

import { SubscriptionWebhookService } from './subscriptionWebhook.service';
import { RazorpayAuthGuard } from '@app/common/auth/razorpay-auth.guard';

@ApiTags('Subscription Webhook')
@Controller('subscription/webhook')
export class SubscriptionWebhookController {
  constructor(private readonly subscriptionWebhookService: SubscriptionWebhookService) {}

  @Post('/razorpay')
  @UseGuards(RazorpayAuthGuard)
  async create(@Body() data: RazorpayEvent) {
    return await this.subscriptionWebhookService.create(data);
  }
}
