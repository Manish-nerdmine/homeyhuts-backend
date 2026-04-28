import { Inject, Injectable } from '@nestjs/common';
import { PropertyPartnerListDTO } from './dto/propertyPatner.dto';
import { PropertyPatnerListRepository } from './propertyPatner.repository';
import { NOTIFICATIONS_SERVICE } from '@app/common';
import { ClientProxy } from '@nestjs/microservices';
import { lastValueFrom } from 'rxjs';
@Injectable()
export class PropertyPatnerService {
  constructor(
    private readonly propertyPatnerListRepository: PropertyPatnerListRepository,
    @Inject(NOTIFICATIONS_SERVICE) private readonly notificationService: ClientProxy,
  ) {}
  
  async sendCreateNotification(context: Object) {
    const campaignDataMail = this.notificationService.send('triggerActivity', {
      activity: 'BECOME_A_SERVICE_PROVIDER',
      context: context
    })
    let da = await lastValueFrom(campaignDataMail);
    console.log('da', da)
  }

  async create(propertyPartnerListDTO: PropertyPartnerListDTO) {
    const data = await this.propertyPatnerListRepository.create(propertyPartnerListDTO);
    await this.sendCreateNotification({
      toGuestMail: data?.email,
      fullName: data?.name,
      userEmail: data?.email,
      experience: data?.propertyManagement?.yearsOfExperience,
      platefrom: data?.propertyManagement?.platforms,
      computer: data?.propertyManagement?.computerSkill,
      service: data?.propertyManagement?.additionalInfo,
      other: data?.propertyManagement?.otherSkill,
      additionalInfo: data?.propertyManagement?.additionalInfo,
      ...data
    })
    return data;
  }
}
