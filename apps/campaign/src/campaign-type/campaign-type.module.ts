import { Module } from '@nestjs/common';
import { DatabaseModule } from '@app/common';
import { CampaignTypeController } from './campaign-type.controller';
import { CampaignTypeRepository } from './campaign-type.repository';
import { CampaignTypeServices } from './campaign-type.services';
import { CampaignType, CampaignTypeSchema } from '../models';
@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([{ name: CampaignType.name, schema: CampaignTypeSchema }]),
  ],
  controllers: [CampaignTypeController],
  providers: [CampaignTypeServices, CampaignTypeRepository],
  exports: [CampaignTypeServices],
})
export class CampaignTypeModule {}
