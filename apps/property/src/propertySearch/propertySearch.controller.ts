import { Controller, Get, Inject, Post, Query, UseGuards } from '@nestjs/common';
import { REQUEST } from '@nestjs/core';
import { ApiTags } from '@nestjs/swagger';

import { AUTH_SERVICE, CurrentUser, FlexibleAuthGuard, UserDocument } from '@app/common';
import { CACHE_MANAGER, Cache } from '@nestjs/cache-manager';
import { ClientProxy } from '@nestjs/microservices';
import { lastValueFrom } from 'rxjs';
import { PropertyService } from '../property/property.service';
import { PropertyChatBotSearchDto, PropertyHomePageListDto, PropertySearchDto } from './dto';
import { PropertySearchService } from './propertySearch.service';

@ApiTags('Property search')
@Controller('property-search')
export class PropertySearchController {
  constructor(
    private readonly propertyService: PropertyService,
    private readonly propertySearchService: PropertySearchService,
    @Inject(REQUEST) private readonly request: Request,
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
    @Inject(AUTH_SERVICE) private authClient: ClientProxy,
  ) {}

  @Get('/chat-bot')
  async propertySearchForChatBot(@Query() propertyChatBotSearchDto: PropertyChatBotSearchDto) {
    if (propertyChatBotSearchDto?.propertySerialId) {
      const propertySerialIds = propertyChatBotSearchDto.propertySerialId
        .split(',')
        .map((id) => id.trim());

      const propertyInfoArray = await Promise.all(
        propertySerialIds.map(async (propertySerialId) => {
          const propertyInfo = await this.propertyService.getPropertyInfoForChatbot(
            { propertySerialId: Number(propertySerialId) },
            {
              checkIn: propertyChatBotSearchDto.checkIn,
              checkOut: propertyChatBotSearchDto.checkOut,
            },
          );

          return propertyInfo || {};
        }),
      );

      const filteredData = await Promise.all(
        propertyInfoArray.map(async (property: any) => {
          const countryStateInfo = await lastValueFrom(
            this.authClient.send('getCountryState', property?.propertyAddress?.state),
          );
          const address = property.propertyAddress || {};
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          const { _id, status, deleted, deletedAt, updatedAt, ...filteredAddress } = address;

          function removeHtmlTags(text) {
            let cleanedText = text.replace(/<[^>]+>/g, ' ');
            cleanedText = cleanedText.replace(/\s+/g, ' ').trim();
            return cleanedText;
          }

          const propertyType = Array.isArray(property?.propertyType)
            ? property.propertyType.map((el) => el.name)
            : [];
          const propertyAmenities = Array.isArray(property?.propertyAmenities)
            ? property.propertyAmenities.map((el) => el.name)
            : [];
          const propertyUnique = Array.isArray(property?.propertyUnique)
            ? property.propertyUnique.map((el) => el.name)
            : [];

          return {
            _id: property._id,
            title: property.title,
            description: removeHtmlTags(property.description),
            propertyId: property.propertySerialId,
            checkIn: property.checkIn,
            checkOut: property.checkOut,
            propertyType,
            propertyAmenities,
            propertyUnique,
            priceDetails: property.priceDetails,
            propertyAddress: {
              ...filteredAddress,
              stateName: countryStateInfo.stateName,
              countryName: countryStateInfo.countryName,
            },
            bedRoom: property.bedRoom,
            bathRoom: property.bathRoom,
            guestAllowed: property.guestAllowed,
            bed: property.bed,
            hotPrice: property.hotPrice,
            shortTermCancellationPolicy: property.shortTermCancellationPolicy,
            longTermCancellationPolicy: property.longTermCancellationPolicy,
          };
        }),
      );

      return {
        data: filteredData,
        pageSize: filteredData.length,
        totalCount: filteredData.length,
        totalPages: 1,
      };
    } else {
      const propertySearchDto: PropertySearchDto = {
        page: propertyChatBotSearchDto.page,
        pageSize: propertyChatBotSearchDto.pageSize,
        neLat: propertyChatBotSearchDto.neLat,
        neLng: propertyChatBotSearchDto.neLng,
        swLat: propertyChatBotSearchDto.swLat,
        swLng: propertyChatBotSearchDto.swLng,
        extendSearch: propertyChatBotSearchDto.extendSearch,
        checkIn: propertyChatBotSearchDto.checkIn,
        checkOut: propertyChatBotSearchDto.checkOut,
        beds: propertyChatBotSearchDto.beds,
        bedRooms: propertyChatBotSearchDto.bedRooms,
        bathRooms: propertyChatBotSearchDto.bathRooms,
        propertyType: propertyChatBotSearchDto.propertyType,
        propertyUnique: propertyChatBotSearchDto.propertyUnique,
        discounts: propertyChatBotSearchDto.discounts,
        hotPrice: propertyChatBotSearchDto.hotPrice,
        specialGateway: propertyChatBotSearchDto.specialGateway,
        typeOfPlace: propertyChatBotSearchDto.typeOfPlace,
        amenities: propertyChatBotSearchDto.amenities,
        houseRules: propertyChatBotSearchDto.houseRules,
        priceMax: propertyChatBotSearchDto.priceMax,
        priceMin: propertyChatBotSearchDto.priceMin,
        adults: propertyChatBotSearchDto.adults,
        children: propertyChatBotSearchDto.children,
        sortBy: propertyChatBotSearchDto.sortBy,
        searchType: propertyChatBotSearchDto.searchType,
        propertySerialId: propertyChatBotSearchDto.propertySerialId,
      };

      const response = await this.propertySearchService.propertySearch(propertySearchDto);
      const filteredData = await Promise.all(
        response.data.map(async (property: any) => {
          const countryStateInfo = await lastValueFrom(
            this.authClient.send('getCountryState', property?.propertyAddress?.state),
          );
          const address = property.propertyAddress || {};
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          const { _id, status, deleted, deletedAt, updatedAt, ...filteredAddress } = address;
          function removeHtmlTags(text) {
            let cleanedText = text.replace(/<[^>]+>/g, ' ');
            cleanedText = cleanedText.replace(/\s+/g, ' ').trim();
            return cleanedText;
          }
          return {
            _id: property._id,
            title: property.title,
            description: removeHtmlTags(property.description),
            propertyId: property.propertySerialId,
            checkIn: property.checkIn,
            checkOut: property.checkOut,
            propertyType: property?.propertyType?.map((el) => el.name) || [],
            propertyAmenities: property?.propertyAmenities?.map((el) => el.name) || [],
            propertyUnique: property?.propertyUnique?.map((el) => el.name) || [],
            priceDetails: property.priceDetails,
            propertyAddress: {
              ...filteredAddress,
              stateName: countryStateInfo.stateName,
              countryName: countryStateInfo.countryName,
            },
            bedRoom: property.bedRoom,
            bathRoom: property.bathRoom,
            guestAllowed: property.guestAllowed,
            bed: property.bed,
            hotPrice: property.hotPrice,
            shortTermCancellationPolicy: property.shortTermCancellationPolicy,
            longTermCancellationPolicy: property.longTermCancellationPolicy,
          };
        }),
      );
      return {
        data: filteredData,
        pageSize: response.pageSize,
        totalCount: response.totalCount || 0,
        totalPages: Math.ceil(response.totalPages) || 1,
      };
    }
  }

  @UseGuards(FlexibleAuthGuard)
  @Get('')
  async propertySearch(@Query() propertySearchDto: PropertySearchDto) {
    const result = await this.propertySearchService.propertySearch(propertySearchDto);
    return result;
  }

  @UseGuards(FlexibleAuthGuard)
  async postPropertySearch(
    @Query() propertySearchDto: PropertySearchDto,
    @CurrentUser() user: UserDocument,
  ) {
    // const getFromSearchCache = await this.cacheManager.get(`property-search-${this.request.url}`);

    // if (getFromSearchCache) {
    //   return getFromSearchCache;
    // }

    const result = await this.propertySearchService.propertySearch(propertySearchDto, user);
    // await this.cacheManager.set(`property-search-${this.request.url}`, result, 12 * 60000);
    return result;
  }

  @Post('v2-old')
  @UseGuards(FlexibleAuthGuard)
  async postPropertySearchV2(
    @Query() propertySearchDto: PropertySearchDto,
    @CurrentUser() user: UserDocument,
  ) {
    const result = await this.propertySearchService.propertySearchV2(propertySearchDto, user);
    return result;
  }

  @Get('v2-old')
  @UseGuards(FlexibleAuthGuard)
  async getPropertySearchV2(
    @Query() propertySearchDto: PropertySearchDto,
    @CurrentUser() user: UserDocument,
  ) {
    return await this.propertySearchService.propertySearchV2(propertySearchDto, user);
  }

  @Get('home-page-list')
  async propertyHomePageList(@Query() propertyHomePageListDto: PropertyHomePageListDto) {
    return await this.propertySearchService.propertyListHomePage(propertyHomePageListDto);
  }

  @UseGuards(FlexibleAuthGuard)
  @Get('home-page-list-v2')
  async postPropertyHomePageList(
    @CurrentUser() user: UserDocument,
    @Query() propertyHomePageListDto: PropertyHomePageListDto,
  ) {
    return await this.propertySearchService.propertyListHomePageV6Optimized(
      propertyHomePageListDto,
      user,
    );
  }

  @UseGuards(FlexibleAuthGuard)
  @Get('home-page-list-v9')
  async propertyHomePageListV9(
    @CurrentUser() user: UserDocument,
    @Query() propertyHomePageListDto: PropertyHomePageListDto,
  ) {
    return await this.propertySearchService.propertyListHomePageV9Optimized(
      propertyHomePageListDto,
      user,
    );
  }


  @UseGuards(FlexibleAuthGuard)
  @Get('home-page-list-v4')
  async propertyHomePageListV4(
    @CurrentUser() user: UserDocument,
    @Query() propertyHomePageListDto: PropertyHomePageListDto,
  ) {
    return await this.propertySearchService.propertyListHomePageV4Optimized(
      propertyHomePageListDto,
      user,
    );
  }
}
