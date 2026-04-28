import { Controller, Get } from '@nestjs/common';
import { PropertyUniqueService } from './propertyUnique.service';
import { ApiTags } from '@nestjs/swagger';

@ApiTags('Property Unique')
@Controller('property-unique')
export class PropertyUniqueController {
  constructor(private readonly propertyUniqueService: PropertyUniqueService) {}

  @Get()
  async getPropertyUniqueList() {
    return await this.propertyUniqueService.getPropertyUniqueList();
  }
}
