import { Injectable } from '@nestjs/common';
import { CreatePropertyOwnerDto } from './dto/createPropertyOwnerUser.dto';
import { PropertyOwnerUserRepository } from './propertyOwnerUser.repository';
import { PropertyOwnerUserDocument } from '@app/common';
import { PropertyOwnerListDto } from './dto/propertyOwnerList.dto'
import { Types } from 'mongoose';
import { HostUserService } from '../hostUser/hostUser.service';

@Injectable()
export class PropertyOwnerUserService {
  constructor(
    private readonly propertyOwnerUserRepository: PropertyOwnerUserRepository,
    private readonly hostUserService: HostUserService,
  ) {}

  async createPropertyOwner(createPropertyOwnerDto: CreatePropertyOwnerDto) {
    return await this.propertyOwnerUserRepository.createPropertyOwner(createPropertyOwnerDto);
  }

  async updatePropertyOwner(_id: Types.ObjectId, data: Partial<PropertyOwnerUserDocument>) {
    return await this.propertyOwnerUserRepository.updatePropertyOwner(_id, data);
  }

  async getPropertyOwnerList(propertyOwnerListDto: PropertyOwnerListDto) {
    const propertyOwnerList = await this.propertyOwnerUserRepository.getPropertyOwnerList();
    const hostUserList = await this.hostUserService.getHostandPropertyOwnerList(propertyOwnerListDto);

    const mergedUserList = [
      ...propertyOwnerList.map((item) => item.user),
      ...hostUserList.data.map((item) => item.user),
    ];

    return mergedUserList;
  }
}
