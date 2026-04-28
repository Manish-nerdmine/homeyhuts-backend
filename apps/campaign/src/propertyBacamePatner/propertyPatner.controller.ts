import { Controller, Post, Body } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PropertyPatnerService } from './propertyPatner.services';
import { PropertyPartnerListDTO } from './dto/propertyPatner.dto';

@ApiTags('Property-Become-Patner')
@Controller('property-patner')
export class PropertyPatnerCampaignController {
  constructor(private readonly propertyPatnerService: PropertyPatnerService) {}

  @Post('/')
  async createPropertyCampaign(@Body() propertyPartnerListDTO: PropertyPartnerListDTO) {
    return this.propertyPatnerService.create(propertyPartnerListDTO);
  }
}
