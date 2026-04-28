import {
  AdminAuthGuard,
  BookingEngineAuthGuard,
  CurrentUser,
  FlexibleAuthGuard,
  PasscodeAuthGuard,
  UserDocument,
} from '@app/common';
import { CacheInterceptor, CacheKey, CacheTTL } from '@nestjs/cache-manager';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  UseGuards,
  UseInterceptors,
  UploadedFile, // Added UploadedFile
} from '@nestjs/common';
import { ApiBody, ApiParam, ApiQuery, ApiTags, ApiConsumes } from '@nestjs/swagger'; // Added ApiConsumes
import { FileInterceptor } from '@nestjs/platform-express'; // Added FileInterceptor
import { Response } from 'express';
import { UpdatePropertyGstDto } from './dto/updatePropertyGst.dto';

import { MessagePattern, Payload } from '@nestjs/microservices';

import { Types } from 'mongoose';
import { GetAllPropertyPriceDto } from '../propertyManagePrice/dto/createManagePrice.dto';
import { BookingPropertyDetailDto } from './dto/bookingPropertyDetail.dto';
import { ChatBotUserQueryDto } from './dto/chatBotUserQuery.dto';
import { CreateTripRating } from './dto/createTripRating.dto';
import { GetCancellationPolicyDto } from './dto/getCancellationPolicyInfo.dto';
import { GetFeaturedListDto, GetRegStatusList } from './dto/getFeaturedList.dto';
import { GetNonFeaturedListDto } from './dto/getNonFeaturedList.dto';
import {
  GetDeletedPropertyAdminListDto,
  GetPropertyAdminListDto,
} from './dto/getpropertyAdminList.dto';
import { CreatePropertyBookingLeadDto, GetPropertyBookingDto } from './dto/getPropertyBooking.dto';
import { GetPropertySerialIdDto } from './dto/getPropertyBySerialId.dto';
import { GetPropertyCityDto } from './dto/getPropertyCities.dto';
import {
  GetAdminPropertyManageListDto,
  GetPropertyListDto,
  UpdatePropertyBookingStatusDto,
} from './dto/getPropertyList.dto';
import { GetPropertyListForClusterDto } from './dto/getPropertyListForCluster.dto';
import { GetPropertyVerificationListDto } from './dto/getPropertyVerificationList.dto';
import { ImportExternalCalendarsDto } from './dto/importCalendar.dto';
import { PropertyDetailDto } from './dto/propertyDetail.dto';
import { PropertyInfoForChatbotDto } from './dto/propertyInfoForChatBot.dto';
import { GetPropertyOccupancyDto } from './dto/propertyOccupancy.dto';
import { GetPropertyOccupancyExportDto } from './dto/propertyOccupancyExport.dto';
import { GetPropertyBookingExportDto } from './dto/propertyBookingExport.dto';
import { UpdatePropertyOwnerIdDto } from './dto/updatePropertyOwnerId.dto';
import { UpdatePropertyStatusdDto } from './dto/updatePropertyStatus.dto';
import { UpdateTripRating } from './dto/updateTripRating.dto';
import { GetPropertyWithHostDto } from './dto/getPropertyWithHost.dto';
import { PropertyService } from './property.service';
import { GetPropertyLogsDto } from './dto/getPropertyLogs.dto';
import { UnifiedSearchDto } from './dto/unifiedSearch.dto';


@ApiTags('Property')
@Controller('property')
export class PropertyController {
  constructor(private readonly propertyService: PropertyService) { }

  @ApiParam({ type: String, name: 'propertyId' })
  @Get('logs/:propertyId')
  async getPropertyLogs(
    @Param('propertyId') propertyId: string,
    @Query() query: GetPropertyLogsDto
  ) {
    return await this.propertyService.getPropertyLogs(propertyId, query);
  }

  @ApiBody({ type: PropertyDetailDto })
  @Post()
  @UseGuards(PasscodeAuthGuard)
  async createAndUpdateProperty(
    @CurrentUser() user: UserDocument,
    @Body() propertyDetailDto: PropertyDetailDto,
  ) {
    return await this.propertyService.createAndUpdateProperty(user, propertyDetailDto);
  }

  @ApiBody({ type: UpdatePropertyGstDto })
  @Patch('gst-settings')
  @UseGuards(PasscodeAuthGuard)
  async updatePropertyGst(
    @CurrentUser() user: UserDocument,
    @Body() updatePropertyGstDto: UpdatePropertyGstDto,
  ) {
    return await this.propertyService.updatePropertyGst(updatePropertyGstDto, user);
  }

  // Admin Panel Property Verification Status Change API
  @ApiBody({ type: UpdatePropertyStatusdDto })
  @Patch('verification/status')
  async updatePropertyVerificationStatus(
    @Body() updatePropertyStatusdDto: UpdatePropertyStatusdDto,
  ) {
    return await this.propertyService.updatePropertyStatus(updatePropertyStatusdDto);
  }

  @ApiParam({ type: String, name: 'propertyId' })
  @Post('rate-trip/:propertyId')
  @UseGuards(PasscodeAuthGuard)
  async createTripRating(
    @CurrentUser() user: UserDocument,
    @Param('propertyId') propertyId: string,
    @Body() createTripRating: CreateTripRating,
  ) {
    return await this.propertyService.addRating(propertyId, createTripRating, user);
  }

  @UseGuards(PasscodeAuthGuard)
  @ApiBody({ type: UpdatePropertyOwnerIdDto })
  @ApiParam({ type: String, name: 'propertyId' })
  @Patch('/update/propertyOwner/:propertyId')
  updatePropertyOwnerId(
    @CurrentUser() user: UserDocument,
    @Param('propertyId') propertyId: Types.ObjectId,
    @Body() updatePropertyOwnerIdDto: UpdatePropertyOwnerIdDto,
  ) {
    if (!user.isAdmin) {
      throw new BadRequestException('Only admin can update user');
    }
    return this.propertyService.updatePropertyOwnerId(propertyId, updatePropertyOwnerIdDto);
  }

  @ApiParam({ type: String, name: 'propertyId' })
  @ApiParam({ type: String, name: 'ratingId' })
  @Put('update-trip-rating/:propertyId/:ratingId')
  @UseGuards(PasscodeAuthGuard)
  async updateTripRating(
    @CurrentUser() user: UserDocument,
    @Param() param: { propertyId: string; ratingId: string },
    @Body() updateTripRating: UpdateTripRating,
  ) {
    if (!user.isAdmin) {
      throw new BadRequestException('Only admin can update review');
    }

    return await this.propertyService.updateRating(param, updateTripRating, user);
  }

  @ApiParam({ type: String, name: 'propertyId' })
  @ApiParam({ type: String, name: 'ratingId' })
  @Delete('delete-trip-rating/:propertyId/:ratingId')
  @UseGuards(PasscodeAuthGuard)
  async deleteTripRating(
    @CurrentUser() user: UserDocument,
    @Param() param: { propertyId: string; ratingId: string },
  ) {
    if (!user.isAdmin) {
      throw new BadRequestException('Only admin can delete review');
    }

    return await this.propertyService.deleteRating(param, user);
  }

  @ApiQuery({ type: String, name: 'propertyId', required: false })
  @Get('get-cancellation-policy')
  async getCancellationPolicyInfo(@Query() getCancellationPolicyDto: GetCancellationPolicyDto) {
    return await this.propertyService.getCancellationPolicyInfo(getCancellationPolicyDto);
  }

  @Get('/manage-property')
  @UseGuards(PasscodeAuthGuard)
  async getManageList(
    @CurrentUser() user: UserDocument,
    @Query() getPropertyListDto: GetPropertyListDto,
  ) {
    return await this.propertyService.getManageList(getPropertyListDto, user);
  }

  @ApiQuery({ type: String, name: 'companyId', required: false })
  @Get('/cities')
  async getManageListCities(@Query() getPropertyCityDto: GetPropertyCityDto) {
    return await this.propertyService.getManageListCities(getPropertyCityDto);
  }

  @Get('verification-list')
  async getPropertyVerificationList(
    @Query() getPropertyVerificationListDto: GetPropertyVerificationListDto,
  ) {
    return await this.propertyService.getPropertyVerificationList(getPropertyVerificationListDto);
  }

  @Get('property-list')
  @UseGuards(PasscodeAuthGuard)
  async getPropertyList(
    @Query() getPropertyAdminListDto: GetPropertyAdminListDto,
    @CurrentUser() user: UserDocument,
  ) {
    return await this.propertyService.getPropertyListAdmin(getPropertyAdminListDto, user);
  }

  @Get('featured-properties')
  async getPropertyFeaturedList(@Query() getFeaturedListDto: GetFeaturedListDto) {
    return await this.propertyService.getFeaturedList(getFeaturedListDto);
  }

  @Get('properties/registration-status')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async getPropertyRegStatusList(@Query() getRegStatusList: GetRegStatusList) {
    return await this.propertyService.getPropertyRegStatusList(getRegStatusList);
  }

  @ApiParam({ type: String, name: 'propertySerialId' })
  @Get('verification-property/:propertySerialId')
  async getVerificationPropertyById(@Param() getPropertySerialIdDto: GetPropertySerialIdDto) {
    return await this.propertyService.getVerificationPropertyById(getPropertySerialIdDto);
  }

  @ApiParam({ type: String, name: 'hostUserId' })
  @Get('/admin-manage-property/:hostUserId')
  async getAdminPropertyManageList(
    @Param() getAdminPropertyManageListDto: GetAdminPropertyManageListDto,
    @Query() getPropertyListDto: GetPropertyListDto,
  ) {
    return await this.propertyService.getAdminPropertyManageList(
      getPropertyListDto,
      getAdminPropertyManageListDto,
    );
  }

  @ApiParam({ type: String, name: 'propertySerialId' })
  @Get('property-with-host/:propertySerialId')
  async getPropertyWithHostById(@Param() getPropertySerialIdDto: GetPropertySerialIdDto) {
    return await this.propertyService.cleanupPastManagingPrices(getPropertySerialIdDto.propertySerialId)
  }

  @ApiParam({ type: String, name: 'propertyId' })
  @UseGuards(PasscodeAuthGuard)
  @Post('update-property-like/:propertyId')
  async updatePropertyLikeStatus(
    @CurrentUser() user: UserDocument,
    @Param('propertyId') propertyId: Types.ObjectId,
  ) {
    if (!(await this.propertyService.getPropertyById(propertyId))) {
      throw new BadRequestException('Property not found');
    }
    return await this.propertyService.updatePropertyLike(propertyId, user);
  }

  @ApiParam({ type: String, name: 'propertyId' })
  @ApiQuery({ type: String, name: 'metadata', required: false })
  @UseGuards(FlexibleAuthGuard)
  @Post('update-property-share/:propertyId')
  async updatePropertyShareCount(
    @Param('propertyId') propertyId: Types.ObjectId,
    @Query('metadata') metadata: object, // Add the query param for metadata
    @CurrentUser() user: UserDocument,
  ) {
    // Check if the property exists
    if (!(await this.propertyService.getPropertyById(propertyId))) {
      throw new BadRequestException('Property not found');
    }

    // Optional: You can validate or log the metadata here

    // Call the service to add the share count, optionally passing metadata if needed
    return await this.propertyService.addShareCount(propertyId, user?._id, metadata);
  }

  @Post('upload-stats-excel')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
        },
      },
    },
  })
  async uploadPropertyStatsExcel(@UploadedFile() file: any) {
    return await this.propertyService.updatePropertyStatsFromExcel(file);
  }

  @ApiParam({ type: Number, name: 'propertySerialId' })
  @ApiQuery({ type: String, name: 'title', required: false })
  @Post('copy-exiting-property/:propertySerialId')
  @UseGuards(PasscodeAuthGuard)
  async copyExistingProperty(
    @CurrentUser() user: UserDocument,
    @Param('propertySerialId') propertySerialId: number,
    @Query('title') title: string,
  ) {
    return await this.propertyService.copyExistingProperty(user, propertySerialId, title);
  }
  @Post('/chatbot/property-query-mail')
  @UseGuards(PasscodeAuthGuard)
  @ApiBody({ type: ChatBotUserQueryDto })
  async chatBotPropertyQueryMail(
    @CurrentUser() user: UserDocument,
    @Body() chatBotUserQueryDto: ChatBotUserQueryDto,
  ) {
    return await this.propertyService.chatBotPropertyQueryMail(user, chatBotUserQueryDto);
  }

  @Post('import/calendar')
  async importExternalCalendars(@Body() importExternalCalendarsDto: ImportExternalCalendarsDto) {
    try {
      const result = await this.propertyService.importExternalCalendars(importExternalCalendarsDto);
      return result;
    } catch (error) {
      throw error; // Automatically handled by NestJS error filters
    }
  }

  @ApiBody({ type: UpdatePropertyBookingStatusDto })
  @UseGuards(PasscodeAuthGuard)
  @Patch('update-booking-lead-status')
  async updatePropertyBookingStatus(
    @Body() updatePropertyBookingStatusDto: UpdatePropertyBookingStatusDto,
  ) {
    return await this.propertyService.updatePropertyBookingStatus(updatePropertyBookingStatusDto);
  }

  @Delete('delete/:propertySerialId')
  @UseGuards(PasscodeAuthGuard)
  async deleteProperty(
    @CurrentUser() user: UserDocument,
    @Param('propertySerialId') propertySerialId: number,
  ) {
    return await this.propertyService.deleteProperty(propertySerialId);
  }

  @UseGuards(PasscodeAuthGuard)
  @Get('booking-leads')
  async getPropertyBookingLeads(
    @CurrentUser() user: UserDocument,
    @Query() getPropertyListDto: GetPropertyListDto,
  ) {
    return await this.propertyService.getPropertyBookingLeads(getPropertyListDto, user);
  }

  @UseGuards(PasscodeAuthGuard)
  @Get('booking-leads/count')
  async getPropertyBookingLeadsCount(
    @CurrentUser() user: UserDocument,
    @Query() getPropertyListDto: GetPropertyListDto,
  ) {
    const count = await this.propertyService.getPropertyBookingLeadsCount(getPropertyListDto, user);
    return { count };
  }

  @ApiParam({ type: String, name: 'propertyShareId' })
  @Get('update-property-share-view/:propertyShareId')
  async updatePropertyShareCountView(@Param('propertyShareId') propertyShareId: Types.ObjectId) {
    return await this.propertyService.updatePropertyShareCountView(propertyShareId);
  }

  @Get('/search-filter')
  async getPropertySearchFilter() {
    return await this.propertyService.getPropertySearchFilter();
  }

  // @UseGuards(FlexibleAuthGuard)
  @ApiParam({ type: Number, name: 'propertySerialId' })
  @Get('preview/:propertySerialId')
  @UseGuards(FlexibleAuthGuard)
  async getPreviewProperty(
    @Param() getPropertySerialIdDto: GetPropertySerialIdDto,
    @CurrentUser() user: UserDocument,
  ) {
    return await this.propertyService.getPreviewPropertyV3(getPropertySerialIdDto, user);
  }

  @ApiBody({ type: CreatePropertyBookingLeadDto })
  @Post('create-booking-lead')
  async createPropertyBookingLead(
    @Body() createPropertyBookingLeadDto: CreatePropertyBookingLeadDto,
  ) {
    return await this.propertyService.createPropertyBookingLead(createPropertyBookingLeadDto);
  }

  @ApiParam({ type: Number, name: 'propertySerialId' })
  @Get('booking/:propertySerialId')
  @UseGuards(FlexibleAuthGuard)
  async getPropertyBooking(
    @Param() getPropertySerialIdDto: GetPropertySerialIdDto,
    @Query() getPropertyBookingDto: GetPropertyBookingDto,
    @CurrentUser() user: UserDocument,
  ) {
    return await this.propertyService.getPropertyBooking(
      getPropertySerialIdDto,
      getPropertyBookingDto,
      user,
    );
  }

  @UseGuards(PasscodeAuthGuard)
  @ApiQuery({ type: String, name: 'search', required: false })
  @Get('user-property')
  async getUserProperty(
    @CurrentUser() user: UserDocument,
    @Query('search') search?: string,
  ) {
    return await this.propertyService.getUserPropertyActivated(user?._id, search);
  }

  @ApiParam({ type: Number, name: 'propertySerialId' })
  @Get('/property-info/:propertySerialId')
  async propertyInfoForChatBot(
    @Param() getPropertySerialIdDto: GetPropertySerialIdDto,
    @Query() propertyInfoForChatbotDto: PropertyInfoForChatbotDto,
  ) {
    return await this.propertyService.getPropertyInfoForChatbot(
      getPropertySerialIdDto,
      propertyInfoForChatbotDto,
    );
  }

  @ApiParam({ type: Number, name: 'propertySerialId' })
  @Get('host-owner-detail/:propertySerialId')
  async getPropertyBookingList(@Param() getPropertySerialIdDto: GetPropertySerialIdDto) {
    return await this.propertyService.getHostAndOwnerDetail(getPropertySerialIdDto);
  }

  @Get('/all-properties-serial')
  async getAllProperties() {
    return await this.propertyService.getAllProperties();
  }

  @Get('/unqiue-properties')
  async getUniqueProperties() {
    return await this.propertyService.getUniuqueList();
  }

  @UseInterceptors(CacheInterceptor)
  @CacheKey('propertyCombFilter:v1')
  @CacheTTL(7200) // 2 hours
  @Get('/property-combined-filter')
  async getPropertyFilterHomePage() {
    return await this.propertyService.getPropertyFilterHomePage();
  }

  @UseInterceptors(CacheInterceptor)
  @CacheKey('propertyCombFilterweb:v1')
  @CacheTTL(7200) // 2 hours
  @Get('/property-combined-filter-web')
  async getPropertyFilterHomePageWeb() {
    return await this.propertyService.getPropertyFilterHomePageWeb();
  }

  @Get('/un-featured-properties')
  async getNonFeaturedList(@Query() getNonFeaturedListDto: GetNonFeaturedListDto) {
    return await this.propertyService.getNonFeaturedList(getNonFeaturedListDto);
  }

  @Get('/property-experience-filter')
  async getPropertyExperience() {
    return await this.propertyService.getExperienceList();
  }

  @Get('/chatbot/property-search-filter')
  async getPropertyFilter() {
    return await this.propertyService.getPropertyTypeFilterForChatBot();
  }

  @Get('/property-occupancy-list')
  @UseGuards(PasscodeAuthGuard)
  async getPropertyOccupancyList(
    @Query() getPropertyOccupancyDto: GetPropertyOccupancyDto,
    @CurrentUser() user: UserDocument,
  ) {
    return await this.propertyService.getPropertyOccupancyList(getPropertyOccupancyDto, user);
  }

  @Get('/property-occupancy-export')
  @UseGuards(PasscodeAuthGuard)
  async exportPropertyOccupancyExcel(
    @Query() dto: GetPropertyOccupancyExportDto,
    @CurrentUser() user: UserDocument,
    @Res() res: Response,
  ) {
    const { filename, buffer } = await this.propertyService.exportPropertyOccupancyExcel(dto, user);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', buffer.length.toString());
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');
    res.status(200);
    return res.end(buffer);
  }

  @Get('/property-bookings-export')
  @UseGuards(PasscodeAuthGuard)
  async exportPropertyBookingDataExcel(
    @Query() dto: GetPropertyBookingExportDto,
    @Res() res: Response,
  ) {
    const { filename, buffer } = await this.propertyService.exportPropertyBookingDataExcel(dto);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', buffer.length.toString());
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');
    res.status(200);
    return res.end(buffer);
  }

  @ApiParam({ type: Number, name: 'propertySerialId' })
  @Get('export/:propertySerialId(\\d+).ics')
  async exportIcal(@Param('propertySerialId') propertySerialId: number, @Res() res: Response) {
    try {
      // Generate the iCal data for the property
      const icalData = await this.propertyService.getIcalLink(propertySerialId);

      if (!icalData) {
        throw new BadRequestException('Failed to generate iCal data');
      }

      // Set headers for the iCal response
      res.setHeader('Content-Type', 'text/calendar');
      res.setHeader('Content-Disposition', `attachment; filename=property-${propertySerialId}.ics`);

      // Send the iCal data
      res.send(icalData);
    } catch (error) {
      console.error(error);
      throw new BadRequestException(error.message);
    }
  }

  @Get('/cluster-property-list')
  @UseGuards(PasscodeAuthGuard)
  async getPropertyListForCluster(
    @Query() getPropertyListForClusterDto: GetPropertyListForClusterDto,
    @CurrentUser() user: UserDocument,
  ) {
    return await this.propertyService.getPropertyListForCluster(getPropertyListForClusterDto, user);
  }


  @Get('/get-deleted-property')
  @UseGuards(PasscodeAuthGuard)
  async getDeletedProperty(
    @Query() getDeletedPropertyAdminListDto: GetDeletedPropertyAdminListDto,
    @CurrentUser() user: UserDocument,
  ) {
    if (!user.isAdmin) {
      throw new BadRequestException('Admin Only Access');
    }
    return await this.propertyService.getDeletedProperty(getDeletedPropertyAdminListDto);
  }

  @Post('/all-property-price')
  @UseGuards(PasscodeAuthGuard)
  async getAllPropertyPrice(
    @Body() getAllPropertyPriceDto: GetAllPropertyPriceDto,
    @CurrentUser() user: UserDocument,
  ) {
    return await this.propertyService.getAllPropertyPrice(getAllPropertyPriceDto, user);
  }

  @Patch('/deactivate-channel-manager-subscription/:propertyId')
  @ApiParam({ type: String, name: 'userId' })
  async deactivateChannelManagerSubscription(@Param('propertyId') propertyId: Types.ObjectId) {
    return await this.propertyService.deactivateChannelManager(propertyId);
  }

  @Post('/all-property-blocks')
  @UseGuards(PasscodeAuthGuard)
  async getAllPropertyBlocks(
    @Body() getAllPropertyPriceDto: GetAllPropertyPriceDto,
    @CurrentUser() user: UserDocument,
  ) {
    return await this.propertyService.getAllPropertyBlocks(getAllPropertyPriceDto, user);
  }

  /**
   * Unified search: returns matching properties (by title/city) and Google Places (locations)
   * Used for the search bar autocomplete dropdown
   */
  @ApiQuery({ type: String, name: 'query', description: 'Search text (min 2 chars)' })
  @ApiQuery({ type: Number, name: 'limit', required: false, description: 'Max results per category (default 6)' })
  @Get('/unified-search')
  async unifiedSearch(@Query() unifiedSearchDto: UnifiedSearchDto) {
    return await this.propertyService.unifiedSearch(unifiedSearchDto);
  }

  @ApiParam({ type: Number, name: 'propertySerialId' })
  @Get('/:propertySerialId(\\d+)')
  async getPropertyBySerialId(@Param() getPropertySerialIdDto: GetPropertySerialIdDto) {
    return await this.propertyService.getPropertyBySerialId(getPropertySerialIdDto);
  }

  @ApiParam({ type: String, name: 'propertyId' })
  @Get('/activate-channel-manager/:propertyId')
  async activateChannelManager(@Param('propertyId') propertyId: Types.ObjectId) {
    return await this.propertyService.activateChannelManager(propertyId);
  }

  @MessagePattern('getPropertyPrice')
  async getPropertyPriceDetail(
    data: [
      getPropertySerialIdDto: GetPropertySerialIdDto,
      getPropertyBookingDto: GetPropertyBookingDto,
    ],
  ) {
    const getPropertySerialIdDto: GetPropertySerialIdDto = data[0];
    const getPropertyBookingDto: GetPropertyBookingDto = data[1];

    return await this.propertyService.getPropertyBooking(
      getPropertySerialIdDto,
      getPropertyBookingDto,
    );
  }

  @MessagePattern('getPropertySerialId')
  async getPropertyData(propertyId: Types.ObjectId) {
    return await this.propertyService.getPropertySerialData(propertyId);
  }

  @MessagePattern('getPropertySerialIds')
  async getPropertyDatas(propertyId: Types.ObjectId[]) {
    return await this.propertyService.getPropertySerialDatas(propertyId);
  }

  @MessagePattern('getPropertyWithHost')
  async getPropertyWithHost(payload: GetPropertyWithHostDto) {
    return await this.propertyService.getPropertyWithHost(payload);
  }


  @MessagePattern('PropertyDetailForCM')
  async getPropertyInfoForCM(propertyId: Types.ObjectId) {
    console.log(propertyId, 'propertyId');

    return await this.propertyService.getPropertyDataForCM(propertyId);
  }

  @MessagePattern('bookingPropertyId')
  async getPropertyId(propertySerialId: string) {
    return await this.propertyService.getBookingPropertyId(propertySerialId);
  }

  @MessagePattern('getPropertyByUserId')
  async getPropertyUserId({ userId, role }) {
    console.log(userId, role, 'userId, role');
    return await this.propertyService.getPropertyUserId(userId, role);
  }


  // Query Optimisation for booking
  @MessagePattern('propertyDetailsForBooking')
  async propertyDetails(bookingPropertyDetailDto: BookingPropertyDetailDto) {
    return await this.propertyService.bookingPropertyDetail(bookingPropertyDetailDto);
  }

  @MessagePattern('get-admin-property-manage-list')
  async getAdminPropertyManageListMessage(data: {
    hostUserId: Types.ObjectId;
    page?: number;
    pageSize?: number;
    search?: string;
    status?: string;
    sortId?: string;
    sortBy?: string;
  }) {
    const getPropertyListDto = {
      page: data.page || 1,
      pageSize: data.pageSize || 10,
      search: data.search,
      status: data.status,
      sortId: data.sortId,
      sortBy: data.sortBy,
    };

    const getAdminPropertyManageListDto = {
      hostUserId: data.hostUserId,
    };

    return await this.propertyService.getAdminPropertyManageList(
      getPropertyListDto,
      getAdminPropertyManageListDto,
    );
  }

  @MessagePattern('getUserProperty')
  async getPropertyUser(data: { userId: Types.ObjectId; title?: string } | Types.ObjectId) {
    // Handle both object with userId/title and direct userId parameter for backward compatibility
    let userId: Types.ObjectId;
    let title: string | undefined;

    if (typeof data === 'object' && 'userId' in data) {
      // New format: { userId, title? }
      userId = data.userId;
      title = data.title;
    } else {
      // Old format: just userId (Types.ObjectId)
      userId = data as Types.ObjectId;
      title = undefined;
    }

    return await this.propertyService.getPropertyUser(userId, title);
  }

  @MessagePattern('getPropertyUserForPayment')
  async getPropertyUserForPayment(@Payload() userId: Types.ObjectId) {
    return await this.propertyService.getPropertyUserForPayment(userId);
  }

  @MessagePattern('getHostProperty')
  async getHostProperty(propertyId: Types.ObjectId[]) {
    return await this.propertyService.getHostProperty(propertyId);
  }

  // New Sales List Property
  @MessagePattern('salesListPropertyInfo')
  async getSalesListProperty(
    data: Types.ObjectId[] | { propertyIds: Types.ObjectId[]; planType?: string },
  ) {
    if (Array.isArray(data)) {
      return await this.propertyService.getSalesListPropertyInfo(data);
    }

    const propertyIds = data?.propertyIds ?? [];
    return await this.propertyService.getSalesListPropertyInfo(propertyIds, data?.planType);
  }

  @MessagePattern('getPropertiesByPlanType')
  async getPropertiesByPlanType(data: { planType: string }) {
    return await this.propertyService.getSalesListPropertyInfoByPlanType(data.planType);
  }

  @MessagePattern('getFeesAndTax')
  async getFeesAndTax() {
    return await this.propertyService.getFeesAndTax();
  }

  @MessagePattern('propertyGlobalSearch')
  async getPropertyGlobalSearch({ search, limit }: { search?: string; limit: number }) {
    return await this.propertyService.getPropertyGlobalSearch(search, limit);
  }

  @MessagePattern('getPropertyBasicDetails')
  async getPropertyBasicDetails(propertyIds: Types.ObjectId[]) {
    return await this.propertyService.getPropertyBasicDetails(propertyIds);
  }

  @MessagePattern('getPropertySerialIdsOrSearch')
  async getPropertySerialDatasOrSearch({
    propertyIds,
    search,
    page,
    pageSize,
  }: {
    propertyIds?: Types.ObjectId[];
    search?: string;
    page?: number;
    pageSize?: number;
  }) {
    return await this.propertyService.getPropertySerialDatasOrSearch(
      propertyIds,
      search,
      page,
      pageSize,
    );
  }

  @MessagePattern('getConnrectedPropertyByUserId')
  async getConnrectedPropertyByUserId(userId: Types.ObjectId) {
    console.log('userId', userId);
    return await this.propertyService.getConnrectedPropertyByUserId(userId);
  }

  @MessagePattern('IsChannelManagerActivated')
  async IsChannelManagerActivated(propertyId: Types.ObjectId) {
    return await this.propertyService.IsChannelManagerActivated(propertyId);
  }

  @MessagePattern('getHostUserIdsWithActiveCM')
  async getHostUserIdsWithActiveCM() {
    return await this.propertyService.getHostUserIdsWithActiveCM();
  }

  @MessagePattern('getHostUserIdsWithCMConnection')
  async getHostUserIdsWithCMConnection() {
    return await this.propertyService.getHostUserIdsWithCMConnection();
  }

  @ApiParam({ type: String, name: 'propertyId' })
  @Patch('update-channel-manager-status/:propertyId')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async updateIsChannelManagerIfConnectedToChannex(
    @Param('propertyId') propertyId: Types.ObjectId,
  ) {
    return await this.propertyService.updateIsChannelManagerIfConnectedToChannex(propertyId);
  }

  @MessagePattern('logPropertyActivity')
  async logPropertyActivity(payload: any) {
    return await this.propertyService.logPropertyActivity(payload);
  }

  @Patch('bulk-update-channel-manager-status')
  // @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async bulkUpdateIsChannelManagerForConnectedProperties() {
    return await this.propertyService.bulkUpdateIsChannelManagerForConnectedProperties();
  }

  // ==================== Booking Engine Endpoints ====================

  /**
   * Get all properties for a host (for booking engine)
   * Uses API key authentication via x-booking-engine-key header
   */
  @ApiTags('Booking Engine')
  @ApiParam({ type: String, name: 'hostUserId' })
  @ApiQuery({ type: Number, name: 'page', required: false })
  @ApiQuery({ type: Number, name: 'pageSize', required: false })
  @Get('booking-engine/properties/:hostUserId')
  @UseGuards(BookingEngineAuthGuard)
  async getBookingEngineProperties(
    @Param('hostUserId') hostUserId: Types.ObjectId,
    @Query() getPropertyListDto: GetPropertyListDto,
  ) {
    const getAdminPropertyManageListDto = { hostUserId };

    console.log("hostUserId", hostUserId)
    return await this.propertyService.getAdminPropertyManageList(
      getPropertyListDto,
      getAdminPropertyManageListDto,
    );
  }

  /**
   * Get a single property details for booking engine
   * Uses API key authentication via x-booking-engine-key header
   */
  @ApiTags('Booking Engine')
  @ApiParam({ type: Number, name: 'propertySerialId' })
  @Get('booking-engine/property/:propertySerialId')
  @UseGuards(BookingEngineAuthGuard)
  async getBookingEnginePropertyDetail(
    @Param() getPropertySerialIdDto: GetPropertySerialIdDto,
  ) {
    return await this.propertyService.getPreviewPropertyV3(getPropertySerialIdDto);
  }

  /**
   * Get property booking/pricing info for booking engine
   * Uses API key authentication via x-booking-engine-key header
   */
  @ApiTags('Booking Engine')
  @ApiParam({ type: Number, name: 'propertySerialId' })
  @Get('booking-engine/property/:propertySerialId/booking')
  @UseGuards(BookingEngineAuthGuard)
  async getBookingEnginePropertyBooking(
    @Param() getPropertySerialIdDto: GetPropertySerialIdDto,
    @Query() getPropertyBookingDto: GetPropertyBookingDto,
  ) {
    return await this.propertyService.getPropertyBooking(
      getPropertySerialIdDto,
      getPropertyBookingDto,
    );
  }
}
