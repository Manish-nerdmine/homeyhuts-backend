import { Module } from '@nestjs/common';
import { DatabaseModule } from '@app/common';
import { CreateCampaignController } from './campaigns.controller';
import { CampaignRepository } from './campaigns.repository';
import { CampaignServices } from './campaigns.services';
import { Campaign, CampaignSchema } from '../models/index';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([{ name: Campaign.name, schema: CampaignSchema }]),
  ],
  controllers: [CreateCampaignController],
  providers: [CampaignServices, CampaignRepository],
  exports: [CampaignServices],
})
export class CampaignsModule {}
