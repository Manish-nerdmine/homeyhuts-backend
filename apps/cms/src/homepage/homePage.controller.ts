import { Controller, Post, Get, Body, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PasscodeAuthGuard } from '@app/common';

import { HomePageContentDto } from './dto/homePageDto.dto';
import { OffersDto } from './dto/offerDto.dto';
import { DestinationsDto } from './dto/destinationDto.dto';
import { HomePageContentService } from './homePage.service';

@ApiTags('HomePage')
@Controller('home-page')
export class HomePageController {
  constructor(private readonly homePageContentService: HomePageContentService) {}

  @Post('/header')
  @UseGuards(PasscodeAuthGuard)
  async create(@Body() homePageContentDto: HomePageContentDto) {
    return this.homePageContentService.create(homePageContentDto);
  }

  @Post('/offer')
  @UseGuards(PasscodeAuthGuard)
  async createOffer(@Body() offerDto: OffersDto) {
    return this.homePageContentService.createOffer(offerDto);
  }

  @Post('/destination')
  @UseGuards(PasscodeAuthGuard)
  async createDestination(@Body() homePageContentDestinationDto: DestinationsDto) {
    return this.homePageContentService.createDestination(homePageContentDestinationDto);
  }

  @Get('/header')
  async getHeader() {
    return this.homePageContentService.getHeroSection();
  }

  @Get('/offer')
  async getOffer() {
    return this.homePageContentService.getOffers();
  }

  @Get('/destination')
  async getDestination() {
    return this.homePageContentService.getDestinations();
  }

  @Get('/homepage')
  async getHomePage() {
    return this.homePageContentService.getHomePage();
  }
}
