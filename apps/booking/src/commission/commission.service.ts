import { Injectable } from '@nestjs/common';
import { CommissionRepository } from './commission.repository';
import { sendResponse } from '@app/common';
import { UpdateCommissionValues } from './dto/updateCommission.dto';
import { GetCommissionDto } from './dto/getCommission.dto';
import { CreateCommissionValues } from './dto/addCommission.dto';
@Injectable()
export class CommissionService {
  constructor(private readonly commissionRepository: CommissionRepository) {}

  async updateCommission(updateCommissionValues: UpdateCommissionValues) {
    const Commission = await this.commissionRepository.findOne({
      name: updateCommissionValues.name,
    });
    if (Commission) {
      return sendResponse('Commission name and already used ');
    }
    await this.commissionRepository.updateCommission(updateCommissionValues);
    return sendResponse('Commission Updated ');
  }

  async getCommission(getCommissionDto: GetCommissionDto) {
    return await this.commissionRepository.getCommission(getCommissionDto);
  }

  async getAllCommission() {
    return await this.commissionRepository.getAllCommission();
  }

  async getCommissionUsingCode(code: string[]) {
    return await this.commissionRepository.find({ code: { $in: code } });
  }

  async addCommission(createCommissionValues: CreateCommissionValues) {
    const Commission = await this.commissionRepository.findOne({
      name: createCommissionValues.name,
      code: createCommissionValues.code,
    });
    if (Commission) {
      return sendResponse('Commission name and code is already used ');
    }
    return await this.commissionRepository.addCommission(createCommissionValues);
  }
}
