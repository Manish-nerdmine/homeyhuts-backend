import { CurrentUser, PasscodeAuthGuard, UserDocument } from '@app/common';
import { Body, Controller, Post, Put, UseGuards } from '@nestjs/common';
import { MessagePattern } from '@nestjs/microservices';
import { ApiTags } from '@nestjs/swagger';
import { Types } from 'mongoose';
import { UpdatePropertySettingValuedDto } from '../property/dto/updatePropertySettingValue.dto';
import { PropertyService } from '../property/property.service';
import { CreatePropertySettingDto } from './dto/propertySetting.dto';
import { SortFeaturedPropertyDto } from './dto/sortFeaturedProperty.dto';
import { PropertySettingsService } from './propertySettings.service';

@ApiTags('Property Settings')
@Controller('property-settings')
export class PropertySettingsController {
  constructor(
    private readonly propertySettingsService: PropertySettingsService,
    private readonly propertyService: PropertyService,
  ) { }

  @UseGuards(PasscodeAuthGuard)
  @Post()
  async createPropertySettings(
    @CurrentUser() user: UserDocument,
    @Body() createPropertySettingDto: CreatePropertySettingDto,
  ) {
    return await this.propertySettingsService.createPropertySettings(
      createPropertySettingDto,
      user,
    );
  }

  @Put('update-property')
  @UseGuards(PasscodeAuthGuard)
  async updatePropertySettingValue(
    @Body() updatePropertySettingValuedDto: UpdatePropertySettingValuedDto,
    @CurrentUser() user: UserDocument,
  ) {
    return await this.propertyService.updatePropertyStatus(
      updatePropertySettingValuedDto,
    );
  }

  @Post('sort-featured-property')
  @UseGuards(PasscodeAuthGuard)
  async sortFeaturedProperty(@Body() sortFeaturedProperty: SortFeaturedPropertyDto) {
    return await this.propertySettingsService.sortFeaturedProperty(sortFeaturedProperty);
  }

  @MessagePattern('getSettingsData')
  async getPropertySettingsData({ value, propertyId }) {
    return await this.propertySettingsService.getPropertySettingsData(value, propertyId);
  }

  @MessagePattern('getSettingsList')
  async getPropertySettingsList(propertyId: Types.ObjectId[]) {
    return await this.propertySettingsService.getPropertySettingsList(propertyId);
  }
}
