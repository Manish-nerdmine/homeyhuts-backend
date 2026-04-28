import dayjs from 'dayjs';
import { Types } from 'mongoose';
import { sendResponse } from '@app/common';
import { BadRequestException, Injectable, UnprocessableEntityException } from '@nestjs/common';

import { GetLmsPromoDetailDto } from './dto/getLmsPromoDetail.dto';
import { CheckLmsPromoCodeDto } from './dto/checkLmsPromoCode.dto';
import { CreateLmsPromocodeDto } from './dto/createLmsPromoCode.dto';

import { LmsPromocodeRepository } from './lmsPromoCode.repository';

@Injectable()
export class LmsPromocodeService {
  constructor(private readonly lmsPromocodeRepository: LmsPromocodeRepository) {}
  async createLmsPromoCode(createLmsPromocodeDto: CreateLmsPromocodeDto) {
    if (createLmsPromocodeDto?.promoId) {
      return await this.lmsPromocodeRepository.updateLmsPromoCode(createLmsPromocodeDto);
    }

    const checkExistCode = await this.lmsPromocodeRepository.findOne({
      status: true,
      code: createLmsPromocodeDto?.code,
    });

    if (checkExistCode) {
      throw new UnprocessableEntityException('Code Already Exist');
    }

    return await this.lmsPromocodeRepository.createLmsPromoCode(createLmsPromocodeDto);
  }

  async deleteLmsPromoCode(_id: Types.ObjectId) {
    return await this.lmsPromocodeRepository.deleteLmsPromoCode(_id);
  }

  async getAllLmsPromoCode(getLmsPromoDetailDto: GetLmsPromoDetailDto) {
    return await this.lmsPromocodeRepository.getAllLmsPromoCode(getLmsPromoDetailDto);
  }

  async getPromoCodeLms(code: string) {
    return await this.lmsPromocodeRepository.findOne({ code, status: true, deleted: false });
  }

  async checkLmsPromoCode(checkLmsPromoCodeDto: CheckLmsPromoCodeDto) {
    const currentDate = dayjs(new Date()).format('YYYY-MM-DD');
    const promoCode = await this.lmsPromocodeRepository.checkLmsPromoCode(checkLmsPromoCodeDto);

    if (promoCode) {
      const startDate = dayjs(promoCode.startDate).format('YYYY-MM-DD');
      const endDate = dayjs(promoCode.endDate).format('YYYY-MM-DD');
      if (currentDate >= startDate && currentDate <= endDate) {
        return sendResponse('Promo code applied successfully');
      } else {
        throw new BadRequestException('Promo code is expired');
      }
    }
    throw new BadRequestException('Promo code is Invalid');
  }
}
