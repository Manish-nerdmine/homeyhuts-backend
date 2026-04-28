import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

import { PropertyExperienceService } from './propertyExperience.service';

@ApiTags('Property Experience')
@Controller('property-Experience')
export class PropertyExperienceController {
  constructor(private readonly propertyExperienceService: PropertyExperienceService) {}

  @Get()
  async propertyExperienceList() {
    return this.propertyExperienceService.propertyExperienceList();
  }
}
