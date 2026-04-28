import { ApiTags } from '@nestjs/swagger';
import { Controller, Post, Body, HttpCode } from '@nestjs/common';

import { WebHookService } from './webHook.service';
import { ChannexEvent } from './contracts';

@ApiTags('Webhook')
@Controller('webhook')
export class WebHookController {
  constructor(private readonly webHookService: WebHookService) {}

  @Post('/')
  @HttpCode(200)
  createWebHook(@Body() data: ChannexEvent) {
    return this.webHookService.createWebHook(data);
  }
}
