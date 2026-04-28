import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { CreatePromocodeDto } from './dto/createPromoCode.dto';
import { PromocodeRepository } from './promocode.repository';
import { Types } from 'mongoose';
import { GetPromoDetailDto } from './dto/getPromoDetail.dto';
import { CheckPromoCodeDto } from './dto/checkPromoCode.dto';
import { sendResponse } from '@app/common';
import dayjs from 'dayjs';

@Injectable()
export class PromocodeService {
  constructor(private readonly promocodeRepository: PromocodeRepository) {}
  async createPromoCode(createPromocodeDto: CreatePromocodeDto) {
    if (createPromocodeDto?.promoId) {
      return await this.promocodeRepository.updatePromoCode(createPromocodeDto);
    }

    const checkExistCode = await this.promocodeRepository.findOne({
      status: true,
      code: createPromocodeDto?.code,
    });

    if (checkExistCode) {
      throw new UnprocessableEntityException('Code Already Exist');
    }

    return await this.promocodeRepository.createPromoCode(createPromocodeDto);
  }

  async deletePromoCode(_id: Types.ObjectId) {
    return await this.promocodeRepository.deletePromoCode(_id);
  }

  async getAllPromoCode(getPromoDetailDto: GetPromoDetailDto) {
    return await this.promocodeRepository.getAllPromoCode(getPromoDetailDto);
  }

  async getPromoCode(code: string) {
    return await this.promocodeRepository.findOne({ code, status: true, deleted: false });
  }

  async checkPromoCode(checkPromoCodeDto: CheckPromoCodeDto) {
    const currentDate = dayjs(new Date()).format('YYYY-MM-DD');
    const promoCode = await this.promocodeRepository.checkPromoCode(checkPromoCodeDto);

    if (promoCode) {
      const startDate = dayjs(promoCode.startDate).format('YYYY-MM-DD');
      const endDate = dayjs(promoCode.endDate).format('YYYY-MM-DD');
      if (currentDate >= startDate && currentDate <= endDate) {
        return sendResponse('Promo code applied successfully');
      } else {
        throw new UnprocessableEntityException('Promo code is expired');
      }
    }
    throw new UnprocessableEntityException('Promo code is Invalid');
  }
}
