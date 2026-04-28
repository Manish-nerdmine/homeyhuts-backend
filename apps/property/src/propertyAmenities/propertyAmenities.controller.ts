import { Controller, Get } from '@nestjs/common';
import { PropertyAmenitiesService } from './propertyAmenities.service';
import { ApiTags } from '@nestjs/swagger';

@ApiTags('Property Amenities')
@Controller('property-amenities')
export class PropertyAmenitiesController {
  constructor(private readonly propertyAmenitiesService: PropertyAmenitiesService) {}

  @Get()
  async propertyDefaultAmenities() {
    return await this.propertyAmenitiesService.propertyDefaultAmenities();
  }

  @Get('/type')
  async propertyAmenitiesByTypes() {
    return await this.propertyAmenitiesService.propertyAmenitiesByTypes();
  }
}
