import { Injectable } from '@nestjs/common';
import { ApprovalModel } from '@app/common/models/travelAgent';
import { ApprovalDto } from 'apps/travelAgent/src/dto/common.dto';
import { Types } from 'mongoose';

@Injectable()
export class ApprovalRepository {
  constructor(private readonly approvalModel: ApprovalModel) {}

  async getActiveApprovel() {
    return await this.approvalModel.getActive();
  }

  async create(approvalDto: ApprovalDto) {
    return await this.approvalModel.create(approvalDto);
  }

  async getByUserId(userId: Types.ObjectId) {
    return await this.approvalModel.findOne({userId: userId});
  }

  async updateApproval(approvalId: Types.ObjectId, approvalDto: ApprovalDto) {
    return await this.approvalModel.findOneAndUpdate({_id: approvalId}, approvalDto);
  }
}
