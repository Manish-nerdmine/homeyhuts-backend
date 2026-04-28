import { ApiTags } from '@nestjs/swagger';
import { Controller, Get, Query, Post, UseGuards } from '@nestjs/common';

import { PropertySearchService, PropertyListService } from './propertySearch.service';
import { CurrentUser, FlexibleAuthGuard, UserDocument } from '@app/common';
import { PropertySearchDto, PropertyHomePageListDto } from './dto';

@ApiTags('Property search')
@Controller('property-search')
export class PropertySearchController {
  constructor(
    private readonly propertySearchService: PropertySearchService,
    private readonly propertyListService: PropertyListService,
  ) {}

  @UseGuards(FlexibleAuthGuard)
  @Get('v3')
  async getPropertySearchV3(
    @Query() propertySearchDto: PropertySearchDto,
    @CurrentUser() user: UserDocument,
  ) {
    return await this.propertySearchService.propertySearchV3(propertySearchDto, user?._id);
  }

  @Post('v3')
  async postPropertySearchV3(
    @Query() propertySearchDto: PropertySearchDto,
    @CurrentUser() user: UserDocument,
  ) {
    return await this.propertySearchService.propertySearchV3(propertySearchDto, user?._id);
  }

  @Post('v2')
  @UseGuards(FlexibleAuthGuard)
  async postPropertySearchV2(
    @Query() propertySearchDto: PropertySearchDto,
    @CurrentUser() user: UserDocument,
  ) {
    return await this.propertySearchService.propertySearch(propertySearchDto, user?._id);
  }

  @Get('v2')
  @UseGuards(FlexibleAuthGuard)
  async getPropertySearchV2(
    @Query() propertySearchDto: PropertySearchDto,
    @CurrentUser() user: UserDocument,
  ) {
    return await this.propertySearchService.propertySearch(propertySearchDto, user?._id);
  }

  @UseGuards(FlexibleAuthGuard)
  @Get('home-page-list-v3')
  async getPropertyList(
    @CurrentUser() user: UserDocument,
    @Query() propertyHomePageListDto: PropertyHomePageListDto,
  ) {
    return await this.propertyListService.propertyList(propertyHomePageListDto, user?._id);
  }
}
