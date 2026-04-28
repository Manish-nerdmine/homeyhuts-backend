import { Controller, Get, Post, Body, Param, Delete } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CreateCampaignEntitesServices } from './campaign-entries.services';
import { CreateCampaignEntitesDto, CreateOtpVerifyDto } from './dto/index';

@ApiTags('Campaigns-entries')
@Controller('campaigns-entries')
export class CampaignEntriesController {
  constructor(private readonly createCampaignEntitesServices: CreateCampaignEntitesServices) {}
  @Post()
  async create(@Body() createCampaignEntitesDto: CreateCampaignEntitesDto) {
    return this.createCampaignEntitesServices.create(createCampaignEntitesDto);
  }

  @Get()
  async findAll() {
    return this.createCampaignEntitesServices.findAll();
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.createCampaignEntitesServices.findOne(id);
  }

  @Delete(':id')
  async remove(@Param(':id') id: string) {
    return this.createCampaignEntitesServices.remove(id);
  }

  @Get('/send-otp')
  async sentotp() {
    return this.createCampaignEntitesServices.sentotp();
  }

  @Post('/verify-otp')
  async verifyOtp(@Body() createOtpVerifyDto: CreateOtpVerifyDto) {
    return this.createCampaignEntitesServices.verifyOtp(createOtpVerifyDto);
  }
}
