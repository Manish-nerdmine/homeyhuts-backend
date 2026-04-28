import { Injectable } from '@nestjs/common';
import { AgreementModel } from '@app/common/models/travelAgent';
import { Types } from 'mongoose';   
import { CreateAgreementDto }  from 'apps/travelAgent/src/dto/common.dto';
@Injectable()
export class AgreementRepository {
  constructor(private readonly agreementModel: AgreementModel) {}

  async getActiveAgreements() {
    return await this.agreementModel.getActive();
  }

  async createAgreement(createAgreementDto: CreateAgreementDto) {
    return await this.agreementModel.create(createAgreementDto);
  }

  async getAgreementById(_id: Types.ObjectId) {
    return await this.agreementModel.findOne({ _id: _id });    
  }

  async updateAgreement(_id: Types.ObjectId, updateAgreementDto: CreateAgreementDto) {
    return await this.agreementModel.findOneAndUpdate({ _id: _id }, updateAgreementDto);
  }

  async getAgreementByAgentId(agentId: Types.ObjectId) {
    return await this.agreementModel.findOne({ agentId: agentId, status: true });
  }

  async updateAgreementStatusByAgentId(agentId: Types.ObjectId) {
    return await this.agreementModel.findOneAndUpdate({ agentId: agentId, status: false });
  }
}