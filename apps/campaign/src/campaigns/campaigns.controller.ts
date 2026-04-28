import { Controller, Post, Get, Body } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CampaignServices } from './campaigns.services';
import { CampaignDto } from './dto/campaign.dto';

@ApiTags('Campaigns')
@Controller('campaign')
export class CreateCampaignController {
  constructor(private readonly campaignServices: CampaignServices) {}

  @Get('/debug-sentry')
  async getError() {
    throw new Error('Debug Error!!!');
  }

  @Post('/')
  async createOrUpdateCampaign(@Body() campaignData: CampaignDto) {
    return this.campaignServices.createOrUpdateCampaign(campaignData);
  }
}
