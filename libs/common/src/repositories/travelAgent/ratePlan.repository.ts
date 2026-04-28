import { Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import { RatePlanModel } from '@app/common/models/travelAgent';
import { RatePlanDto, UpdateRatePlan, UpdateRatePlanDto }  from 'apps/travelAgent/src/dto/common.dto';

@Injectable()
export class RatePlanRepository {
  constructor(private readonly ratePlanModel: RatePlanModel) {}

  async getActiveRatePlans() {
    return await this.ratePlanModel.getActive();
  }

  async getRatePaln(){
    return await this.ratePlanModel.find();
  }

  async create(ratePlanDto: RatePlanDto) {
    return await this.ratePlanModel.create(ratePlanDto);
  }

  async getRatePlanById(ratePlanType: Types.ObjectId) {
    return await this.ratePlanModel.find({ratePlanType: ratePlanType});
  }

  async updateRatePlan(ratePlanId: Types.ObjectId, updateRatePlan: UpdateRatePlan) {
    return await this.ratePlanModel.findByIdAndUpdate(ratePlanId, updateRatePlan);
  }

  async getRatePlanValue(){
    try{
    const ratePlans =  await this.ratePlanModel.find()
    const ratePlanValues = ratePlans.map(plan => plan.value);
    return ratePlanValues;
    }catch(error){
      console.log("Error", error)
    }
  }

  async updateRatePlanValue(updateRatePlanDto: UpdateRatePlanDto){
    return await this.ratePlanModel.findOneAndUpdate({_id:updateRatePlanDto?.ratePlanId }, {$set: {
      value: updateRatePlanDto?.value,
      updatedDate: new Date()
    }});
  }
   
}
