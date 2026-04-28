import { Injectable } from '@nestjs/common';
import { PropertyAccommodationTypeRepository } from './accommodationType.repository';
import { Types } from 'mongoose';

@Injectable()
export class PropertyAccommodationTypeService {
  constructor(
    private readonly propertyAccommodationTypeRepository: PropertyAccommodationTypeRepository,
  ) {}

  async getAccommodationTypeList() {
    return await this.propertyAccommodationTypeRepository.getPropertyAccommodationTypeList();
  }

  async getAccommodationTypeListId() {
    return await this.propertyAccommodationTypeRepository.getPropertyAccommodationTypeListId();
  }

  async getAccommodationTypeById(id: Types.ObjectId) {
    return await this.propertyAccommodationTypeRepository.getPropertyAccommodationTypeListById(id);
  }
}
