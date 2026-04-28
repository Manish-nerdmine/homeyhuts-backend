import { Injectable } from '@nestjs/common';

import { PropertyExperienceRepository } from './propertyExperience.repository';

@Injectable()
export class PropertyExperienceService {
  constructor(private readonly propertyExperienceRepository: PropertyExperienceRepository) {}

  async propertyExperienceList() {
    return await this.propertyExperienceRepository.getPropertyExperienceList();
  }

}
