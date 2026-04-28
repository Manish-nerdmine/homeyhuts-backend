import { Module } from '@nestjs/common';
import { DatabaseModule } from '@app/common';
import { CampaignEntriesController } from './campaign-entries.controller';
import { CampaignEntitsRepository } from './campaign-entries.repository';
import { CreateCampaignEntitesServices } from './campaign-entries.services';
import { CampaignEntry, CampaignEntrySchema } from '../models';
@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([{ name: CampaignEntry.name, schema: CampaignEntrySchema }]),
  ],
  controllers: [CampaignEntriesController],
  providers: [CreateCampaignEntitesServices, CampaignEntitsRepository],
  exports: [CreateCampaignEntitesServices],
})
export class CamaignEntriesModule {}