import { Inject, Injectable, BadRequestException } from '@nestjs/common';
import { PropertyBecomePartnerDocumentDTO } from './dto/propertyInformation.dto';
import { PropertyBecomePatnerRepository } from './propertyInformation.repository';
import { NOTIFICATIONS_SERVICE, sendResponse, AUTH_SERVICE } from '@app/common';
import { ClientProxy } from '@nestjs/microservices';
import { lastValueFrom } from 'rxjs';
@Injectable()
export class PropertyBecomePatnerService {
  constructor(
    private readonly propertyBecomePatnerRepository: PropertyBecomePatnerRepository,
    @Inject(NOTIFICATIONS_SERVICE) private readonly notificationService: ClientProxy,
    @Inject(AUTH_SERVICE) private readonly authClient: ClientProxy
  ) {}

  async sendCreatePropertyCampaignNotification(context: Object) {
    const campaignDataMail = this.notificationService.send('triggerActivity', {
      activity: 'GET_YOUR_HOMESTAY_LISTED',
      context: context
    })
    await lastValueFrom(campaignDataMail);
  }

  async createPropertyCampaign(propertyBecomePartnerDocumentDTO: PropertyBecomePartnerDocumentDTO) {
    if (propertyBecomePartnerDocumentDTO?.propertyCampaignId) {
      // Update multiple propertInfromation
      const campaignData = await this.propertyBecomePatnerRepository.findOne({
        _id: propertyBecomePartnerDocumentDTO?.propertyCampaignId,
      });
      const data =  {
        email: campaignData?.email,
        phone: campaignData?.phone,
        firstName: propertyBecomePartnerDocumentDTO?.firstName,
        lastName: propertyBecomePartnerDocumentDTO?.lastName,
        countryCode: propertyBecomePartnerDocumentDTO?.countryCode,
      }
      try{
     await lastValueFrom(this.authClient.send('createUser', data));

      }catch(err){
        console.log("error", err)
      }



    
      await this.propertyBecomePatnerRepository.findOneAndUpdate(
        {
          _id: propertyBecomePartnerDocumentDTO.propertyCampaignId,
        },
        {
          $push: {
            propertyInformation: propertyBecomePartnerDocumentDTO?.propertyInformation
          },
        },
      );

      await this.sendCreatePropertyCampaignNotification(
        {
          toGuestMail: campaignData?.email,
          fullName: campaignData?.name,
          serviceType: campaignData?.propertyService,
          contact: campaignData?.email + '/' + campaignData?.phone,
          ...propertyBecomePartnerDocumentDTO?.propertyInformation[0],
        }
      )
      return sendResponse('Added Successfully');
    }
    // const propertyCampaignData = await this.propertyBecomePatnerRepository.findOne({
    //   $or: [
    //     { email: propertyBecomePartnerDocumentDTO?.email },
    //     { phone: propertyBecomePartnerDocumentDTO?.phone }
    //   ]
    // });
    
    // if(propertyCampaignData) {
    //   throw new BadRequestException('Email or Phone number already exist');
    // }
    let isUserExist = false;
    try{
    const data = {
      email: propertyBecomePartnerDocumentDTO?.email,
      phone: propertyBecomePartnerDocumentDTO?.phone
    }
    const userData =  await lastValueFrom(this.authClient.send('checkEmailorPhone', data));
    if(userData){
      isUserExist = true
    }
    }catch(err){
      console.log("error", err)
    }

    const result =  await this.propertyBecomePatnerRepository.create({
      ...propertyBecomePartnerDocumentDTO,
      name : propertyBecomePartnerDocumentDTO?.firstName + ' ' + propertyBecomePartnerDocumentDTO?.lastName,
    });
    return {
      ...result,
      isUserExist: isUserExist
    }
 
  }
}