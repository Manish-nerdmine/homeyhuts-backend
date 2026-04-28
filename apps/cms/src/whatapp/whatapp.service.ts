import { Injectable } from '@nestjs/common';
import { WhatappRespository } from './whatapp.respository';
import { UpdateWhatappContent } from './dto/updateWhatappDto.dto';

@Injectable()
export class WhatappContentService {
  constructor(private readonly whatappRespository: WhatappRespository) {}

  async update(updateWhatappContent: UpdateWhatappContent) {
    return await this.whatappRespository.whatAppUpdate(updateWhatappContent);
  }

  async getWhatsappByCode(code: string) {
    return await this.whatappRespository.getWhatsappByCode(code);
  }

  async getAll() {
    return await this.whatappRespository.get();
  }
}
