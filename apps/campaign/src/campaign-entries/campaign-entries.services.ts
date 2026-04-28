import { Injectable, Inject } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { NOTIFICATIONS_SERVICE, sendResponse, campainRegistrationDefaultOtp } from '@app/common';
import { CreateCampaignEntitesDto, CreateOtpVerifyDto } from './dto';
import { CampaignEntitsRepository } from './campaign-entries.repository';

@Injectable()
export class CreateCampaignEntitesServices {
  constructor(
    private readonly campaignEntitsRepository: CampaignEntitsRepository,
    @Inject(NOTIFICATIONS_SERVICE) private readonly notificationService: ClientProxy,
    private readonly reflector: Reflector,
    private readonly configService: ConfigService,
  ) {}
  async create(createCampaignEntitesDto: CreateCampaignEntitesDto) {
    const Campaigndata = await this.campaignEntitsRepository.create({
      ...createCampaignEntitesDto,
    });
    // This triggers the notification service to send an email
    this.notificationService.emit('notify_email', {
      email: createCampaignEntitesDto.data.email,
      text: "Thanks for entering in hosts VIP list, we'll be in touch",
    });
    return Campaigndata;
  }

  async findAll() {
    return this.campaignEntitsRepository.find({});
  }

  async findOne(_id: string) {
    return this.campaignEntitsRepository.findOne({ _id });
  }

  async remove(_id: string) {
    return this.campaignEntitsRepository.findOneAndDelete({ _id });
  }

  async sentotp() {
    return sendResponse('Your otp here !');
  }

  async verifyOtp(createOtpVerifyDto: CreateOtpVerifyDto) {
    if (campainRegistrationDefaultOtp === createOtpVerifyDto.otp) {
      return sendResponse('Otp is verify');
    } else {
      return sendResponse('Invalid Otp');
    }
  }
}
