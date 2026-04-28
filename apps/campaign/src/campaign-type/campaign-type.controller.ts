import { Controller, Get, Post, Body, Param, Delete } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CampaignTypeServices } from './campaign-type.services';
import { CreateCampaignTypeDto } from './dto/campaign-type.dto';

@ApiTags('Campaigns-type')
@Controller('campaign-type')
export class CampaignTypeController {
  constructor(private readonly campaignTypeServices: CampaignTypeServices) {}

  @Post()
  async create(@Body() createCampigntypeDto: CreateCampaignTypeDto) {
    return this.campaignTypeServices.create(createCampigntypeDto);
  }

  @Get()
  async findAll() {
    return this.campaignTypeServices.findAll();
  }

  @Delete(':id')
  async remove(@Param(':id') id: string) {
    return this.campaignTypeServices.remove(id);
  }
}
