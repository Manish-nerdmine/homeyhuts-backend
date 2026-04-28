import { Injectable } from '@nestjs/common';
import { TravelAgentTypeModel } from '@app/common/models/travelAgent';

@Injectable()
export class RatePlanTypeRepository {
  constructor(private readonly travelAgentTypeModel: TravelAgentTypeModel) {}

  async getActiveRatePlans() {
    return await this.travelAgentTypeModel.getActive();
  }

  async getRatePlanType() {
    return await this.travelAgentTypeModel.find()
  }
  
}
