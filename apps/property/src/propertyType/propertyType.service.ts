import { Injectable } from '@nestjs/common';

import { PropertyTypeRepository } from './propertyType.repository';

@Injectable()
export class PropertyTypeService {
  constructor(private readonly propertyTypeRepository: PropertyTypeRepository) {}

  async propertyTypeList() {
    return await this.propertyTypeRepository.getPropertyTypeList();
  }

  async getPropertyTypeId() {
    return await this.propertyTypeRepository.getPropertyTypeId();
  }
}
