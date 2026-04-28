import { Body, Controller, Post } from '@nestjs/common';
import { CreatePropertyViewCountDto } from './dto/createPropertyViewCount.dto';
import { PropertyViewCountService } from './propertyViewCount.service';

@Controller('property-view-count')
export class PropertyViewCountController {
  constructor(private readonly propertyViewCountService: PropertyViewCountService) { }

  @Post()
  async create(@Body() createPropertyViewCountDto: CreatePropertyViewCountDto) {
    return await this.propertyViewCountService.createPropertyViewCount(createPropertyViewCountDto);
  }
}
