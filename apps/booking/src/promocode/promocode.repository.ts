import { Model, Types } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { AbstractRepository } from '@app/common';
import { Injectable, Logger } from '@nestjs/common';

import { PromoCodeDocument } from '../models';
import { CreatePromocodeDto } from './dto/createPromoCode.dto';
import { CheckPromoCodeDto } from './dto/checkPromoCode.dto';
import { GetPromoDetailDto } from './dto/getPromoDetail.dto';

@Injectable()
export class PromocodeRepository extends AbstractRepository<PromoCodeDocument> {
  protected readonly logger = new Logger(PromocodeRepository.name);

  constructor(
    @InjectModel(PromoCodeDocument.name)
    PromoCodeModel: Model<PromoCodeDocument>,
  ) {
    super(PromoCodeModel);
  }

  async createPromoCode(createPromocodeDto: CreatePromocodeDto) {
    const { name, code, discounts, startDate, endDate } = createPromocodeDto;

    const promoCodeCreation = await this.model.create({
      name: name,
      code: code,
      discounts: discounts,
      startDate: startDate,
      endDate: endDate,
    });

    return promoCodeCreation;
  }

  async updatePromoCode(createPromocodeDto: CreatePromocodeDto) {
    const { name, discounts, startDate, endDate } = createPromocodeDto;

    const upadatePromo = await this.model.findOneAndUpdate(
      { _id: createPromocodeDto?.promoId },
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

    return upadatePromo;
  }

  async deletePromoCode(_id: Types.ObjectId) {
    return await this.model.findOneAndUpdate({ _id }, { $set: { status: false, deleted: true } });
  }

  async getAllPromoCode(getPromoDetailDto: GetPromoDetailDto) {
    const { page, pageSize, search } = getPromoDetailDto;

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

    const getAllPromos = await this.model
      .find(findCondition)
      .collation({ locale: 'en', numericOrdering: true })
      .skip(skipCondition)
      .sort({ _id: -1 })
      .limit(pageSize)
      .exec();

    return {
      data: getAllPromos,
      totalCount: totalCount,
      totalPage: +pageTotal,
      pageSize: pageSize,
    };
  }

  async checkPromoCode(checkPromoCodeDto: CheckPromoCodeDto) {
    return await this.model.findOne({ code: checkPromoCodeDto.code, status: true, deleted: false });
  }
}
