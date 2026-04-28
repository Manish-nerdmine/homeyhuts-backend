import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

import { PropertyTypeService } from './propertyType.service';

@ApiTags('Property Type')
@Controller('property-type')
export class PropertyTypeController {
  constructor(private readonly propertyTypeService: PropertyTypeService) {}

  @Get()
  async propertyTypeList() {
    return this.propertyTypeService.propertyTypeList();
  }
}
