import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { Injectable, Logger } from '@nestjs/common';
import { AbstractRepository, BookingMasterCommissionDocument } from '@app/common';

import { GetCommissionDto } from './dto/getCommission.dto';
import { CreateCommissionValues } from './dto/addCommission.dto';
import { UpdateCommissionValues } from './dto/updateCommission.dto';
@Injectable()
export class CommissionRepository extends AbstractRepository<BookingMasterCommissionDocument> {
  protected readonly logger = new Logger(CommissionRepository.name);

  constructor(
    @InjectModel(BookingMasterCommissionDocument.name)
    CommissionModel: Model<BookingMasterCommissionDocument>,
  ) {
    super(CommissionModel);
  }

  // Add Commission ;
  async addCommission(createCommissionValues: CreateCommissionValues) {
    return await this.model.create(createCommissionValues);
  }
  async updateCommission(updateCommissionValues: UpdateCommissionValues) {
    const { name, value, isPercentage, commissionId } = updateCommissionValues;
    await this.model.findByIdAndUpdate(
      { _id: commissionId },
      {
        $set: {
          name: name,
          value: value,
          isPercentage: isPercentage,
        },
      },
      { new: true },
    );
  }

  async getCommission(getCommissionDto: GetCommissionDto) {
    const { page, pageSize } = getCommissionDto;

    const skip = (page - 1) * pageSize;

    const projectFields = {
      $project: {
        _id: 1,
        name: '$name',
        value: '$value',
        code: '$code',
        type: '$type',
        isPercentage: '$isPercentage',
      },
    };
    const paginationStage = {
      $skip: skip,
    };

    const limitStage = {
      $limit: pageSize,
    };

    const countStage = {
      $count: 'total',
    };

    const pipeline = [projectFields, paginationStage, limitStage];
    const countPipeline = [projectFields, countStage];

    const [result, countResult] = await Promise.all([
      this.model.aggregate(pipeline),
      this.model.aggregate(countPipeline),
    ]);

    const totalCount = countResult.length > 0 ? countResult[0].total : 0;
    const totalPages = Math.ceil(totalCount / pageSize);

    return {
      result,
      totalCount: totalCount,
      totalPages: totalPages,
      pageSize: pageSize,
    };
  }

  async getAllCommission() {
    return await this.model.find();
  }
}
