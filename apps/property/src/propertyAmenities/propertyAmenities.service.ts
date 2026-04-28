import { Injectable } from '@nestjs/common';
import { PropertyAmenitiesRepository } from './propertyAmenities.repository';

@Injectable()
export class PropertyAmenitiesService {
  constructor(private readonly propertyAmenitiesRepository: PropertyAmenitiesRepository) {}

  async propertyDefaultAmenities() {
    return await this.propertyAmenitiesRepository.getPropertyDefaultAmenitiesList();
  }
  async propertyAmenitiesByTypes() {
    return await this.propertyAmenitiesRepository.getPropertyAmenitiesTypeList();
  }

  async propertyAmenitiesForFilter() {
    return await this.propertyAmenitiesRepository.getPropertyAmenitiesForFilter();
  }
}
