import { Controller, Get } from '@nestjs/common';
import { PropertyAccommodationTypeService } from './accommodationType.service';
import { ApiTags } from '@nestjs/swagger';

@ApiTags('Property Accommodation')
@Controller('property-accommodation-type')
export class PropertyAccommodationTypeController {
  constructor(
    private readonly propertyAccommodationTypeService: PropertyAccommodationTypeService,
  ) {}

  @Get()
  async getAccommodationTypeList() {
    return await this.propertyAccommodationTypeService.getAccommodationTypeList();
  }
}
