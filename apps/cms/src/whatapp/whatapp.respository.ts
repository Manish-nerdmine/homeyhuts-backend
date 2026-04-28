import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AbstractRepository, WhataapContentDocument } from '@app/common';
import { UpdateWhatappContent } from './dto/updateWhatappDto.dto';

@Injectable()
export class WhatappRespository extends AbstractRepository<WhataapContentDocument> {
  protected readonly logger = new Logger(WhataapContentDocument.name);

  constructor(
    @InjectModel(WhataapContentDocument.name)
    WhataapContentModel: Model<WhataapContentDocument>,
  ) {
    super(WhataapContentModel);
  }

  async whatAppUpdate(updateWhatappContent: UpdateWhatappContent) {
    return await this.model.findByIdAndUpdate(
      { _id: updateWhatappContent._id },
      {
        name: updateWhatappContent.name,
        url: updateWhatappContent.link,
        phone: updateWhatappContent.phone,
      },
      { new: true },
    );
  }

  async getWhatsappByCode(code: string) {
    const result = await this.model.findOne({ code: code }).exec();

    if (!result) {
      throw new BadRequestException('No Record Found!');
    }

    return result;
  }

  async get() {
    return await this.model.find();
  }
}
