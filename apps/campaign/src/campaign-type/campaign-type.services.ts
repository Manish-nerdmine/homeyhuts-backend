import { Injectable } from '@nestjs/common';
import { CreateCampaignTypeDto } from './dto/campaign-type.dto';
import { CampaignTypeRepository } from './campaign-type.repository';
@Injectable()
export class CampaignTypeServices {
  constructor(private readonly campaignTypeRepository: CampaignTypeRepository) {}
  async create(createCampigntype: CreateCampaignTypeDto) {
    const newHostInterest = await this.campaignTypeRepository.create({
      ...createCampigntype,
    });
    return newHostInterest;
  }

  async findAll() {
    return this.campaignTypeRepository.find({});
  }

  async findOne(_id: string) {
    return this.campaignTypeRepository.findOne({ _id });
  }

  async remove(_id: string) {
    return this.campaignTypeRepository.findOneAndDelete({ _id });
  }
}
