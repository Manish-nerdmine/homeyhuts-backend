import { Inject, Injectable, BadRequestException } from '@nestjs/common';

import { PropertyRepository } from '../property/property.repository';

import { PropertyRequestInfoRepository } from './propertyRequestInfo.repository';
import { PropertyVerificationReasonDto } from './dto/createPropertyRequestInfo.dto';
import { GetPropertyVerificationReasonDto } from './dto/getPropertyRequestInfo.dto';
import { MessageToHostDto } from './dto/createMessageToHost.dto';
import { UserDocument } from '@app/common';
import { CACHE_MANAGER, Cache } from '@nestjs/cache-manager';

@Injectable()
export class PropertyRequestInfoService {
  constructor(
    private readonly propertyRequestInfoRepository: PropertyRequestInfoRepository,
    private readonly propertyRepository: PropertyRepository,
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
  ) {}

  async propertyVerificationReason(propertyVerificationReasonDto: PropertyVerificationReasonDto) {
    return await this.propertyRequestInfoRepository.propertyVerificationReason(
      propertyVerificationReasonDto,
    );
  }

  async messageToHost(messageToHostDto: MessageToHostDto, user: UserDocument) {
    return await this.propertyRequestInfoRepository.messageToHost(messageToHostDto, user?.email);
  }

  async getVerificationRequestInfo(
    getPropertyVerificationReasonDto: GetPropertyVerificationReasonDto,
  ) {
    const getpropertyDetail = await this.propertyRepository.getPropertyId({
      propertySerialId: getPropertyVerificationReasonDto?.propertySerialId,
    });
    if (getpropertyDetail) {
      return await this.propertyRequestInfoRepository.getVerificationRequestInfo(
        getpropertyDetail?._id,
      );
    }
    throw new BadRequestException('Property not found');
  }
}
