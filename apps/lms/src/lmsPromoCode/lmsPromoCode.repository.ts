import { Model, Types } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { Injectable, Logger } from '@nestjs/common';
import { AbstractRepository, LmsPromoCodeDocument } from '@app/common';

import { CheckLmsPromoCodeDto } from './dto/checkLmsPromoCode.dto';
import { GetLmsPromoDetailDto } from './dto/getLmsPromoDetail.dto';
import { CreateLmsPromocodeDto } from './dto/createLmsPromoCode.dto';

@Injectable()
export class LmsPromocodeRepository extends AbstractRepository<LmsPromoCodeDocument> {
  protected readonly logger = new Logger(LmsPromocodeRepository.name);

  constructor(
    @InjectModel(LmsPromoCodeDocument.name)
    LmsPromoCodeModel: Model<LmsPromoCodeDocument>,
  ) {
    super(LmsPromoCodeModel);
  }

  async createLmsPromoCode(createLmsPromocodeDto: CreateLmsPromocodeDto) {
    const { name, code, discounts, startDate, endDate } = createLmsPromocodeDto;

    const lmsPromoCodeCreation = await this.model.create({
      name: name,
      code: code,
      discounts: discounts,
      startDate: startDate,
      endDate: endDate,
    });

    return lmsPromoCodeCreation;
  }

  async updateLmsPromoCode(createLmsPromocodeDto: CreateLmsPromocodeDto) {
    const { name, discounts, startDate, endDate } = createLmsPromocodeDto;

    const upadateLmsPromo = await this.model.findOneAndUpdate(
      { _id: createLmsPromocodeDto?.promoId },
      {
        $set: {
          name: name,
          discounts: discounts,
          startDate: startDate,
          endDate: endDate,
        },
      },
      {
        new: true,
      },
    );

    return upadateLmsPromo;
  }

  async deleteLmsPromoCode(_id: Types.ObjectId) {
    return await this.model.findOneAndUpdate({ _id }, { $set: { status: false, deleted: true } });
  }

  async getAllLmsPromoCode(getLmsPromoDetailDto: GetLmsPromoDetailDto) {
    const { page, pageSize, search } = getLmsPromoDetailDto;

    const findCondition = {
      $and: [
        {
          $or: [
            {
              name: {
                $regex: search || '',
                $options: 'i',
              },
            },
            {
              code: {
                $regex: search || '',
                $options: 'i',
              },
            },
          ],
        },
        { status: true },
        {
          deleted: false,
        },
      ],
    };

    const totalCount = await this.model.countDocuments(findCondition).exec();
    const pageTotal = Math.floor((totalCount - 1) / pageSize) + 1;
    const skipCondition = (page - 1) * pageSize;

    const getAllLmsPromos = await this.model
      .find(findCondition)
      .collation({ locale: 'en', numericOrdering: true })
      .skip(skipCondition)
      .sort({ _id: -1 })
      .limit(pageSize)
      .exec();

    return {
      data: getAllLmsPromos,
      totalCount: totalCount,
      totalPage: +pageTotal,
      pageSize: pageSize,
    };
  }

  async checkLmsPromoCode(checkLmsPromoCodeDto: CheckLmsPromoCodeDto) {
    return await this.model.findOne({ code: checkLmsPromoCodeDto.code, status: true });
  }
}
