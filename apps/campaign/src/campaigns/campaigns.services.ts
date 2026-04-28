import { Inject, Injectable } from '@nestjs/common';
import { CampaignDto } from './dto/campaign.dto';
import { CampaignRepository } from './campaigns.repository';
import { NOTIFICATIONS_SERVICE, emailTemplates } from '@app/common';
import { ClientProxy } from '@nestjs/microservices';
import { ConfigService } from '@nestjs/config';
@Injectable()
export class CampaignServices {
  constructor(
    private readonly campaignRepository: CampaignRepository,
    private readonly configService: ConfigService,
    @Inject(NOTIFICATIONS_SERVICE) private readonly notificationService: ClientProxy,
  ) {}
  async createOrUpdateCampaign(campaignData: CampaignDto) {
    if (campaignData?.campaignId) {
      const updatedData = await this.campaignRepository.findOneAndUpdate(
        {
          _id: campaignData.campaignId,
        },
        campaignData,
      );
      if (campaignData?.agreement === true) {
        this.notificationService.emit('notify_email', {
          email: updatedData?.email,
          data: {
            name: updatedData?.fullName,
          },
          templateName: emailTemplates.hostInterestPageWelcomeEmail.name,
          subject: emailTemplates.hostInterestPageWelcomeEmail.subject,
        });

        this.notificationService.emit('notify_email', {
          email: `${this.configService.get('ADMIN_EMAIL')}`,
          data: {
            name: updatedData?.fullName,
            location: updatedData?.cities,
          },
          templateName: emailTemplates.hostInterestPageAdminEmail.name,
          subject: emailTemplates.hostInterestPageAdminEmail.subject,
        });
      }
      return updatedData;
    }

    return await this.campaignRepository.create(campaignData);
  }
}
