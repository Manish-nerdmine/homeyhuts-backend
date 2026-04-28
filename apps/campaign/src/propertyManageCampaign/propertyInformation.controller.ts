import { Controller, Post, Body } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PropertyBecomePatnerService } from './propertyInformation.services';
import { PropertyBecomePartnerDocumentDTO } from './dto/propertyInformation.dto';

@ApiTags('Property-Patner-list')
@Controller('property-patner-list')
export class PropertyListCampaignController {
  constructor(private readonly propertyBecomePatnerService: PropertyBecomePatnerService) {}

  @Post('/')
  async createPropertyCampaign(
    @Body() propertyBecomePartnerDocumentDTO: PropertyBecomePartnerDocumentDTO,
  ) {
    return this.propertyBecomePatnerService.createPropertyCampaign(
      propertyBecomePartnerDocumentDTO,
    );
  }
}
