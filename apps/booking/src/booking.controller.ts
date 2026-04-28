import { ApiBody, ApiParam, ApiQuery, ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  UseGuards,
  Put,
  Delete,
  Query,
  Res,
  UnprocessableEntityException,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { Response } from 'express';

import { BookingService } from './booking.service';
import {
  CreateBookingDto,
  CreateDirectBookingDto,
  CreateBookingRequestDto,
  DirectOfflineBookingDto,
  UpdateDirectOfflineBookingDto,
} from './dto/createBooking.dto';
import { CreateGuestDetails } from './dto/createGuestDetails.dto';
import { MarkAsPaidBodyDto, SalesStatementDto } from './dto/salesStatement.dto';
import { ReceiptPDFDto } from './dto/bookingReceiptsPdf.dto';
import { CreateEmergencyDetails } from './dto/addEmergencyDetails.dto';
import {
  AdminAuthGuard,
  CancellationPriceDetails,
  CurrentUser,
  PasscodeAuthGuard,
  PdfType,
  QueryFrom,
  UserDocument,
} from '@app/common';
import {
  GetBookingChartData,
  GetBookingDetailsDto,
  GetBookingGlobalSearch,
  GetRecentBooking,
  GetBookingDetailsByBookingNumberDto,
} from './dto/getBookingDetails.dto';
import { GetDashboardDataDto } from './dto/dashboard.dto';
import { GetBookingInfoDto } from './dto/getBookingInfo.dto';
import { GetBookingStatusCountDto, GetHostBookingListDto } from './dto/getBookingListDetails.dto';
import { CancellationPolicyType, CreateCancellationDto } from './dto/createCancellation.dto';
import { MessagePattern } from '@nestjs/microservices';
import { Types } from 'mongoose';
import { ReceiptDto } from './dto/bookingReceipt.dto';
import { GetTransactionListDto } from './dto/getTransactionList.dto';
import {
  GetBookingEarningStatementsDto,
  GetInvoicesDto,
  GetReservationList,
  GetTravelAgentBookingList,
  GetBookingRequestDto,
  ApprovedBookingRequestDto,
  DeclinedBookingRequestDto,
  GetReservationSummaryDto,
} from './dto/earningStatements.dto';
import { CreateOtherOTABookingDto } from './bookingOtherOTA/dto/createBookingOtherOTA.dto';
import { GetOtherOTABookingDetailsDto } from './bookingOtherOTA/dto/getOtherOTABookingDetails.dto';
import { MarkAsOtherOTAPaidBodyDto } from './bookingOtherOTA/dto/createBookingOtherOTA.dto';

@ApiTags('Booking')
@Controller('booking')
export class BookingController {
  constructor(private readonly bookingService: BookingService) { }

  @Post('/create')
  @UseGuards(PasscodeAuthGuard)
  @ApiBody({ type: CreateBookingDto })
  async createBooking(
    @CurrentUser() user: UserDocument,
    @Body() createBookingDto: CreateBookingDto,
  ) {
    return await this.bookingService.createBooking(user, createBookingDto);
  }

  @Post('/create-direct-booking')
  @UseGuards(PasscodeAuthGuard)
  @ApiBody({ type: CreateDirectBookingDto })
  async createDirectBooking(
    @CurrentUser() user: UserDocument,
    @Body() createDirectBookingDto: CreateDirectBookingDto,
  ) {
    if (!user.isAdmin) {
      throw new UnauthorizedException();
    }
    return await this.bookingService.createDirectBooking(createDirectBookingDto, user);
  }

  @Post('/create-other-ota-booking')
  @UseGuards(PasscodeAuthGuard)
  @ApiBody({ type: CreateOtherOTABookingDto })
  async createOtherOTABooking(
    @CurrentUser() user: UserDocument,
    @Body() createOtherOTABookingDto: CreateOtherOTABookingDto,
  ) {
    if (!user.isAdmin) {
      throw new UnauthorizedException();
    }
    return await this.bookingService.createOtherOTABooking(createOtherOTABookingDto);
  }

  @Post('/create-booking-request')
  @UseGuards(PasscodeAuthGuard)
  @ApiBody({ type: CreateBookingDto })
  async createBookingRequest(
    @CurrentUser() user: UserDocument,
    @Body() createBookingRequestDto: CreateBookingRequestDto,
  ) {
    return await this.bookingService.createBookingRequest(createBookingRequestDto, user);
  }

  @Put('/cancel-other-ota-booking/:id')
  @UseGuards(PasscodeAuthGuard)
  @ApiParam({ type: String, name: 'id' })
  @ApiBody({ type: CancellationPriceDetails })
  async cancelOtherOTABooking(
    @CurrentUser() user: UserDocument,
    @Param('id') id: string,
    @Body() cancelOTABookingDto: CancellationPriceDetails,
  ) {
    if (!user.isAdmin) {
      throw new UnauthorizedException();
    }
    return await this.bookingService.cancelOtherOTABooking(id, cancelOTABookingDto);
  }

  @Post('/create-direct-offline-booking')
  @UseGuards(PasscodeAuthGuard)
  @ApiOperation({
    summary: 'Create a new direct offline booking',
    description: 'Creates a manual/offline booking for a property. Blocks the dates on calendar and optionally sends notifications to guest and host.',
  })
  @ApiBody({ type: DirectOfflineBookingDto })
  @ApiResponse({ status: 201, description: 'Booking created successfully' })
  @ApiResponse({ status: 400, description: 'Booking already exists for the given dates' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async createDirectOfflineBooking(
    @CurrentUser() user: UserDocument,
    @Body() directOfflineBookingDto: DirectOfflineBookingDto,
  ) {
    return await this.bookingService.createDirectOfflineBooking(directOfflineBookingDto, user);
  }

  @Put('/cancel-booking-request/:bookingId')
  @UseGuards(PasscodeAuthGuard)
  @ApiParam({ type: String, name: 'bookingId' })
  async cancelBookingRequest(
    @Param('bookingId') bookingId: number,
    @CurrentUser() user: UserDocument,
  ) {
    return await this.bookingService.bookingRequestCancel(bookingId, user);
  }

  @Get('/other-ota-booking')
  @UseGuards(PasscodeAuthGuard)
  async getOtherOTABooking(
    @CurrentUser() user: UserDocument,
    @Query() getOtherOTABookingDetailsDto: GetOtherOTABookingDetailsDto,
  ) {
    if (!user.isAdmin) {
      throw new UnauthorizedException();
    }
    return await this.bookingService.getOtherOTABooking(getOtherOTABookingDetailsDto);
  }

  @Get('/manual-booking-details')
  @UseGuards(PasscodeAuthGuard)
  async getManualBookingDetails(
    @CurrentUser() user: UserDocument,
    @Query() getBookingDetailsByBookingNumberDto: GetBookingDetailsByBookingNumberDto,
  ) {
    return await this.bookingService.getManualBookingDetails(
      getBookingDetailsByBookingNumberDto,
      user,
    );
  }

  @Get('/get-booking-request')
  @UseGuards(PasscodeAuthGuard)
  async getBookingRequest(
    @Query() getBookingRequestDto: GetBookingRequestDto,
    @CurrentUser() user: UserDocument,
  ) {
    return await this.bookingService.getBookingRequest(getBookingRequestDto, user);
  }

  @Post('/approved-booking-request')
  @UseGuards(PasscodeAuthGuard)
  @ApiBody({ type: ApprovedBookingRequestDto })
  async approveBookingRequest(
    @Body() approvedBookingRequestDto: ApprovedBookingRequestDto,
    @CurrentUser() user: UserDocument,
  ) {
    return await this.bookingService.approveBookingRequest(user, approvedBookingRequestDto);
  }

  @Post('/declined-booking-request')
  @UseGuards(PasscodeAuthGuard)
  @ApiBody({ type: DeclinedBookingRequestDto })
  async declinedBookingRequest(
    @Body() declinedBookingRequestDto: DeclinedBookingRequestDto,
    @CurrentUser() user: UserDocument,
  ) {
    return await this.bookingService.declinedBookingRequest(user, declinedBookingRequestDto);
  }

  @Put('/other-ota-booking/mark-paid')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  @ApiBody({ type: MarkAsOtherOTAPaidBodyDto })
  async markOtherOTAPayoutAsPaid(@Body() markAsOtherOTAPaidBodyDto: MarkAsOtherOTAPaidBodyDto) {
    return await this.bookingService.markOtherOTAPayoutAsPaid(markAsOtherOTAPaidBodyDto);
  }

  @Post('/chatbot')
  @UseGuards(PasscodeAuthGuard)
  @ApiBody({ type: CreateBookingDto })
  async createBookingChatBot(
    @CurrentUser() user: UserDocument,
    @Body() createBookingDto: CreateBookingDto,
  ) {
    return await this.bookingService.createBooking(user, createBookingDto);
  }

  @Post('/generate-booking-receipt')
  @UseGuards(PasscodeAuthGuard)
  async generateBookingPdf(
    @Body() bookingReceiptDto: ReceiptDto,
    @Res() res: Response,
  ): Promise<any> {
    try {
      await this.bookingService.generatePdf(bookingReceiptDto, PdfType.BOOKINGRECEIPT, res);
    } catch (error) {
      throw new UnprocessableEntityException('Failed to generate PDF');
    }
  }

  @Post('/generate-cancel-receipt')
  @UseGuards(PasscodeAuthGuard)
  async generateCancelPdf(
    @Body() bookingReceiptDto: ReceiptDto,
    @Res() res: Response,
    @CurrentUser() user: UserDocument,
  ): Promise<any> {
    try {
      await this.bookingService.generatePdf(bookingReceiptDto, PdfType.CANCELRECEIPT, res, user);
    } catch (error) {
      throw new UnprocessableEntityException('Failed to generate PDF');
    }
  }


  @Post('/generate-pdf')
  @UseGuards(PasscodeAuthGuard)
  async generatePdf(
    @Body() ReceiptPDFDto: ReceiptPDFDto,
    @Res() res: Response,
    @CurrentUser() user: UserDocument,
  ): Promise<any> {
    try {
      await this.bookingService.generatePdf(ReceiptPDFDto, ReceiptPDFDto?.type, res, user);
    } catch (error) {
      throw new UnprocessableEntityException('Failed to generate PDF');
    }
  }

  @Put('/guest-details')
  @UseGuards(PasscodeAuthGuard)
  @ApiBody({ type: CreateGuestDetails })
  async addGuestDetails(
    @CurrentUser() user: UserDocument,
    @Body() createGuestDetails: CreateGuestDetails,
  ) {
    return await this.bookingService.addGuestDetails(createGuestDetails, user);
  }

  @Put('/guest-emergency')
  @UseGuards(PasscodeAuthGuard)
  @ApiBody({ type: CreateEmergencyDetails })
  async addEmergencyDetails(
    @CurrentUser() user: UserDocument,
    @Body() createEmergencyDetails: CreateEmergencyDetails,
  ) {
    return await this.bookingService.addEmergencyNumberDetails(createEmergencyDetails, user);
  }

  // Create Guest Cancellation
  @Put('/guest-cancel-booking')
  @UseGuards(PasscodeAuthGuard)
  @ApiBody({ type: CreateCancellationDto })
  async createCancellation(
    @CurrentUser() user: UserDocument,
    @Body() createCancellationDto: CreateCancellationDto,
  ) {
    createCancellationDto.cancellationPolicy = CancellationPolicyType.DEFAULT;
    return await this.bookingService.createCancellation(user, createCancellationDto);
  }

  // Create Admin Cancellation
  @Put('/admin-cancel-booking')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  @ApiBody({ type: CreateCancellationDto })
  async createAdminCancellation(
    @CurrentUser() user: UserDocument,
    @Body() createCancellationDto: CreateCancellationDto,
  ) {
    try {
      return await this.bookingService.createCancellation(user, createCancellationDto);
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @Put('/add-notes/:id')
  @UseGuards(PasscodeAuthGuard)
  @ApiParam({ type: String, name: 'id', description: 'MongoDB ObjectId of the booking' })
  @ApiBody({ schema: { type: 'object', properties: { notes: { type: 'string' } } } })
  async addNotesHHBooking(
    @CurrentUser() user: UserDocument,
    @Param('id') id: Types.ObjectId,
    @Body() body: { notes: string },
  ) {
    return await this.bookingService.addNotesHHBooking(id, body.notes, user);
  }

  @Put('/update-direct-offline-booking/:id')
  @UseGuards(PasscodeAuthGuard)
  @ApiOperation({
    summary: 'Update an existing direct offline booking',
    description: 'Updates booking details like dates, amounts, contact info, and attachments. All changes are tracked in booking logs for audit purposes.',
  })
  @ApiParam({ type: String, name: 'id', description: 'MongoDB ObjectId of the booking to update' })
  @ApiBody({ type: UpdateDirectOfflineBookingDto })
  @ApiResponse({ status: 200, description: 'Booking updated successfully' })
  @ApiResponse({ status: 404, description: 'Booking not found' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async updateDirectOfflineBooking(
    @CurrentUser() user: UserDocument,
    @Param('id') id: Types.ObjectId,
    @Body() updateDirectOfflineBookingDto: UpdateDirectOfflineBookingDto,
  ) {
    return await this.bookingService.updateDirectOfflineBooking(id, updateDirectOfflineBookingDto, user);
  }

  @Delete('/delete-direct-offline-booking/:id')
  @UseGuards(PasscodeAuthGuard)
  @ApiOperation({
    summary: 'Cancel/delete a direct offline booking',
    description: 'Soft deletes the booking by marking it as cancelled and unblocks the dates on calendar.',
  })
  @ApiParam({ type: String, name: 'id', description: 'MongoDB ObjectId of the booking to delete' })
  @ApiResponse({ status: 200, description: 'Booking cancelled successfully' })
  @ApiResponse({ status: 404, description: 'Booking not found' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async deleteDirectOfflineBooking(
    @CurrentUser() user: UserDocument,
    @Param('id') id: Types.ObjectId,
  ) {
    return await this.bookingService.deleteDirectOfflineBooking(id, user);
  }



  @Get('/direct-offline-booking')
  @UseGuards(PasscodeAuthGuard)
  @ApiOperation({
    summary: 'Get list of direct offline bookings',
    description: 'Returns paginated list of offline bookings created by the authenticated user.',
  })
  @ApiQuery({ type: Number, name: 'page', description: 'Page number (1-indexed)', example: 1 })
  @ApiQuery({ type: Number, name: 'pageSize', description: 'Number of items per page', example: 10 })
  @ApiResponse({ status: 200, description: 'List of bookings with pagination info' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async getDirectOfflineBooking(
    @CurrentUser() user: UserDocument,
    @Query() query: { page: number; pageSize: number },
  ) {
    return await this.bookingService.getDirectOfflineBookingByBookingUserId(
      user._id,
      query.page,
      query.pageSize,
    );
  }

  @Get('/payout-summary')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async getPayoutSummary(@CurrentUser() user: UserDocument) {
    if (!user?.isAdmin) {
      throw new UnauthorizedException();
    }

    return await this.bookingService.getPayoutSummary();
  }

  @Get('/payouts-list/:type')
  @ApiParam({ type: String, name: 'type' })
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async getPayoutsList(@CurrentUser() user: UserDocument, @Param() params: { type: string }) {
    if (!user?.isAdmin) {
      throw new UnauthorizedException();
    }

    return await this.bookingService.getPayoutList(params.type);
  }

  @Get('/download-direct-offline-invoice/:id')
  @UseGuards(PasscodeAuthGuard)
  @ApiOperation({
    summary: 'Download invoice for a direct offline booking',
    description: 'Generates and downloads the invoice HTML/PDF for a specific direct offline booking.',
  })
  @ApiParam({ type: String, name: 'id', description: 'MongoDB ObjectId of the booking' })
  @ApiResponse({ status: 200, description: 'Invoice generated successfully' })
  @ApiResponse({ status: 404, description: 'Booking not found' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async downloadDirectOfflineInvoice(
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    return await this.bookingService.downloadDirectOfflineBookingInvoice(id, res);
  }

  @Get('/download-direct-offline-invoice-pdf/:id')
  @UseGuards(PasscodeAuthGuard)
  @ApiOperation({
    summary: 'Download PDF invoice for a direct offline booking',
    description: 'Generates and returns a PDF invoice file for direct download (no print dialog).',
  })
  @ApiParam({ type: String, name: 'id', description: 'MongoDB ObjectId of the booking' })
  @ApiResponse({ status: 200, description: 'PDF invoice generated successfully' })
  @ApiResponse({ status: 404, description: 'Booking not found' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async downloadDirectOfflineInvoicePdf(
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    return await this.bookingService.downloadDirectOfflineBookingInvoicePdf(id, res);
  }

  @Get('/booking-manual-details/:_id')
  //@UseGuards(PasscodeAuthGuard)
  async getManualBookingDetailsById(@Param('_id') _id: string) {
    if (!_id) {
      throw new BadRequestException('Booking ID is required');
    }
    return await this.bookingService.getBookingById(_id);
  }

  // Transaction List for Admin Panel
  @Get('/transaction-list')
  @UseGuards(PasscodeAuthGuard)
  async getTransactionList(
    @CurrentUser() user: UserDocument,
    @Query() getTransactionListDto: GetTransactionListDto,
  ) {
    return await this.bookingService.getTransactionList(user, getTransactionListDto);
  }

  // Booking List for Host Manager
  @Get('/trips')
  @UseGuards(PasscodeAuthGuard)
  async getTripList(
    @CurrentUser() user: UserDocument,
    @Query() getBookingDetailsDto: GetBookingDetailsDto,
  ) {
    return await this.bookingService.getTripList(user, getBookingDetailsDto);
  }

  // Booking List for chatBot
  @Get('/trips-list')
  @UseGuards(PasscodeAuthGuard)
  async getTripListForChatBot(
    @CurrentUser() user: UserDocument,
    @Query() getBookingDetailsDto: GetBookingDetailsDto,
  ) {
    return await this.bookingService.getTripListForChatBot(user, getBookingDetailsDto);
  }

  //New Sales Statement
  @Get('/sales-statement')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async salesStatementList(@Query() salesStatementDto: SalesStatementDto) {
    return await this.bookingService.salesStatementv2(salesStatementDto);
  }

  @Post('/mark-payout-paid')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async markPayoutAsPaid(@Body() markAsPaidBodyDto: MarkAsPaidBodyDto) {
    return await this.bookingService.markPayoutAsPaid(markAsPaidBodyDto);
  }

  @Get('/host-booking-list')
  @UseGuards(PasscodeAuthGuard)
  async getHostBookingList(
    @CurrentUser() user: UserDocument,
    @Query() getBookingListDto: GetHostBookingListDto,
  ) {
    return await this.bookingService.getHostBookingList(getBookingListDto, user);
  }

  @Get('booking-status-count')
  @UseGuards(PasscodeAuthGuard)
  async getBookingStatusCount(
    @CurrentUser() user: UserDocument,
    @Query() getBookingStatusCountDto: GetBookingStatusCountDto,
  ) {
    return await this.bookingService.getBookingStatusCount(user, getBookingStatusCountDto);
  }

  @Get('/earning-statement')
  @UseGuards(PasscodeAuthGuard)
  async getEarningStatement(
    @CurrentUser() user: UserDocument,
    @Query() getBookingEarningStatementsDto: GetBookingEarningStatementsDto,
  ) {
    return await this.bookingService.earingsSummary(user, getBookingEarningStatementsDto);
  }

  @Get('/property-wise-statement')
  @UseGuards(PasscodeAuthGuard)
  async propertyWiseEarningsSummary(
    @CurrentUser() user: UserDocument,
    @Query() getBookingEarningStatementsDto: GetBookingEarningStatementsDto,
  ) {
    return await this.bookingService.propertyWiseEarningsSummary(
      user,
      getBookingEarningStatementsDto,
    );
  }

  @Get('/total-earning')
  @UseGuards(PasscodeAuthGuard)
  async totalOwnerEaring(@CurrentUser() user: UserDocument) {
    return await this.bookingService.totalOwnerEraning(user);
  }

  @Post('/sales-statement-excel')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async salesStatementExcl(
    @Body() salesStatementDto: SalesStatementDto,
    @Res() res: Response,
  ): Promise<any> {
    try {
      return await this.bookingService.salesStatementExcelV2(salesStatementDto, res);
    } catch (error) {
      throw new UnprocessableEntityException('Failed to generate Excel');
    }
  }

  @Post('/host-booking-excel')
  @UseGuards(PasscodeAuthGuard)
  async hostBookingExcel(
    @Body() salesStatementDto: SalesStatementDto,
    @Res() res: Response,
    @CurrentUser() user: UserDocument,
  ): Promise<any> {
    try {
      return await this.bookingService.hostBookingExcel(salesStatementDto, res, user);
    } catch (error) {
      throw new UnprocessableEntityException('Failed to generate Excel');
    }
  }

  @Get('/admin-global-search')
  @UseGuards(PasscodeAuthGuard)
  async getAdminGlobalSearch(@Query() { search, filter }: GetBookingGlobalSearch) {
    return await this.bookingService.getAdminGlobalSearch(search, filter);
  }

  @Get('/recents')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async getRecentBookings(@Query() { limit }: GetRecentBooking) {
    return await this.bookingService.getRecentBookings(limit);
  }

  @Get('/day-wise-count')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async getBookingChartData(@Query() { filter }: GetBookingChartData) {
    return await this.bookingService.getBookingChartData(filter);
  }

  @Get('/host-dashboard')
  @UseGuards(PasscodeAuthGuard)
  @ApiTags('Booking')
  @ApiOperation({
    summary: 'Get host dashboard data with occupancy, bookings breakdown, and daily chart',
    description:
      'For host users: returns data for all their properties. For admin users: returns data for all properties or filtered by propertyId if provided.',
  })
  async getHostDashboardData(
    @CurrentUser() user: UserDocument,
    @Query() getDashboardDataDto: GetDashboardDataDto,
  ) {
    return await this.bookingService.getHostDashboardData(
      user,
      getDashboardDataDto.fromDate,
      getDashboardDataDto.toDate,
      getDashboardDataDto.propertyId,
      getDashboardDataDto.dateFilter || 'bookingDate',
    );
  }

  @Get('/host-dashboard-info')
  @UseGuards(PasscodeAuthGuard)
  @ApiTags('Booking')
  @ApiOperation({
    summary: 'Get detailed booking information for host dashboard',
    description:
      'For host users: returns booking details for all their properties. For admin users: returns booking details for all properties or filtered by propertyId if provided.',
  })
  async getHostBookingInfo(
    @CurrentUser() user: UserDocument,
    @Query() getBookingInfoDto: GetBookingInfoDto,
  ) {
    return await this.bookingService.getHostBookingInfo(
      user,
      getBookingInfoDto.fromDate,
      getBookingInfoDto.toDate,
      getBookingInfoDto.propertyId,
      getBookingInfoDto.dateFilter || 'bookingDate',
      getBookingInfoDto.page || 1,
      getBookingInfoDto.pageSize || 10,
    );
  }

  @Get('/travel-agent-booking')
  @UseGuards(PasscodeAuthGuard)
  async getTravelAgentBooking(
    @CurrentUser() user: UserDocument,
    @Query() getTravelAgentBookingList: GetTravelAgentBookingList,
  ) {
    return await this.bookingService.getTravelAgentBooking(getTravelAgentBookingList, user);
  }

  @Get('/travel-agent-booking-status')
  @UseGuards(PasscodeAuthGuard)
  async getSpecificBookingStatusCountsTravelAgent(@CurrentUser() user: UserDocument) {
    return await this.bookingService.getSpecificBookingStatusCountsTravelAgent(user?._id);
  }

  @ApiParam({ type: String, name: 'bookingNo' })
  @Get('/:bookingNo')
  @UseGuards(PasscodeAuthGuard)
  async getBookingDetails(@CurrentUser() user: UserDocument, @Param() bookingNo: string) {
    return await this.bookingService.getBookingDetails(user, bookingNo);
  }

  @ApiParam({ type: String, name: 'bookingNo' })
  @Get('/chatbot/booking-status-trigger/:bookingNo')
  @UseGuards(PasscodeAuthGuard)
  async getGuestDetails(@CurrentUser() user: UserDocument, @Param('bookingNo') bookingNo: string) {
    return await this.bookingService.getBookingDetailForchatBot(user, bookingNo);
  }

  @ApiParam({ type: String, name: 'propertySerialId' })
  @Get('list/:propertySerialId')
  @UseGuards(PasscodeAuthGuard)
  async getBookingsByPropertySerailId(@Param('propertySerialId') propertySerialId: string) {
    return await this.bookingService.getBookingsByPropertyId(propertySerialId);
  }

  @ApiParam({ type: String, name: 'bookingId' })
  @ApiParam({ type: String, name: 'userId' })
  @Get('/send-reminder-guest/:bookingId/:userId')
  @UseGuards(PasscodeAuthGuard)
  async sendReminderGuest(
    @Param('bookingId') bookingId: Types.ObjectId,
    @Param('userId') userId: Types.ObjectId,
  ) {
    return await this.bookingService.sendNotificationtoUser(bookingId, userId);
  }

  @Delete('delete-guest/:bookingId/:guestId')
  @UseGuards(PasscodeAuthGuard)
  async deleteGuestDetailsById(
    @Param('bookingId') bookingId: string,
    @Param('guestId') guestId: string,
    @CurrentUser() user: UserDocument,
  ) {
    return await this.bookingService.deleteGuestInformationById(bookingId, guestId, user);
  }

  @Delete('delete-emergency/:bookingId/:guestId')
  @UseGuards(PasscodeAuthGuard)
  async deleteEmergencyDetails(
    @CurrentUser() user: UserDocument,
    @Param('bookingId') bookingId: string,
    @Param('guestId') guestId: string,
  ) {
    return await this.bookingService.deleteEmergencyDetailsById(bookingId, guestId, user);
  }

  @ApiParam({ type: Number, name: 'bookingId' })
  @Get('/basic-info/:bookingId')
  async getBasicBookingInfo(@Param('bookingId') bookingId: number) {
    return await this.bookingService.getBasicBookingInfo(bookingId);
  }

  // Cancel Booking Refund Amount PriceBreakdown
  @ApiParam({ type: Number, name: 'bookingId' })
  @Get('/cancel-booking-info/:bookingId')
  @UseGuards(PasscodeAuthGuard)
  async getcancellationPriceBreakdown(@Param('bookingId') bookingId: number) {
    return await this.bookingService.getCancellationPricebreakdown(bookingId);
  }

  @Get('/transactions/:bookingId')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  @ApiParam({ type: String, name: 'bookingId' })
  async getTransactionsList(
    @CurrentUser() user: UserDocument,
    @Param('bookingId') bookingId: string,
  ) {
    return await this.bookingService.getTransactionsList(bookingId);
  }

  @Get('/get-booking-user/:userId')
  @ApiParam({ type: String, name: 'userId' })
  async getBookingByUserId(@Param('userId') userId: Types.ObjectId) {
    return await this.bookingService.getBookingByUserId(userId);
  }

  @Get('/invoices/list')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async getInvoicesList(
    @CurrentUser() user: UserDocument,
    @Query() getInvoicesDto: GetInvoicesDto,
  ) {
    return await this.bookingService.getInvoicesList(getInvoicesDto);
  }

  @ApiParam({ type: Number, name: 'bookingId' })
  @Put('/mark-balance-received/:bookingId')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async markBalanceReceived(@Param('bookingId') bookingId: number): Promise<any> {
    return await this.bookingService.markBalanceReceived(bookingId);
  }

  @Get('/booking-request/:bookingId')
  @ApiParam({ name: 'bookingId', type: String, required: true })
  @UseGuards(PasscodeAuthGuard)
  async getBookingRequestbookingId(@Param('bookingId') bookingId: string) {
    return await this.bookingService.getBookingRequestbookingId(Number(bookingId));
  }

  @Get('/reservations/list')
  @UseGuards(PasscodeAuthGuard)
  async getReservationList(
    @Query() getReservationList: GetReservationList,
    @CurrentUser() user: UserDocument,
  ) {
    return await this.bookingService.getReservationList(getReservationList, user);
  }

  @Get('/reservations/summary')
  @UseGuards(PasscodeAuthGuard)
  async getReservationSummary(
    @CurrentUser() user: UserDocument,
    @Query() getReservationSummaryDto: GetReservationSummaryDto,
  ) {
    return await this.bookingService.getReservationSummary(user, getReservationSummaryDto);
  }

  @MessagePattern('getBookingInfo')
  async getBookingInfo(bookingId: string) {
    return await this.bookingService.getBookingInfo(bookingId);
  }

  @MessagePattern('getBookingByPropertyId')
  async getBookingByPropertyId(propertyId: Types.ObjectId) {
    return await this.bookingService.getBookingByPropertyId(propertyId);
  }

  @MessagePattern('getBookingDates')
  async getBookingList(propertyId: Types.ObjectId) {
    return await this.bookingService.getBookingDateList(propertyId);
  }

  @MessagePattern('getBookingsDetail')
  async getBookingsData(_id: Types.ObjectId[]) {
    return await this.bookingService.getBookingDatas(_id);
  }

  @MessagePattern('getBookingDetailsTravelAgent')
  async getBookingDetailsTravelAgent(data: {
    page: number;
    pageSize: number;
    userIds: Types.ObjectId[];
  }) {
    return await this.bookingService.getTravelAgentBookingCounts(data);
  }

  @MessagePattern('getBookingCount')
  async getBookingCountByUserId(userIds: Types.ObjectId[]) {
    return await this.bookingService.getBookingCountByUserId(userIds);
  }

  @MessagePattern('bookingRequestExpired')
  async bookingRequestExpired(data: any) {
    return await this.bookingService.bookingRequestExpired(data);
  }

  @MessagePattern('bookingRequestPaymentsExpired')
  async bookingRequestPaymentsExpired(data: any) {
    return await this.bookingService.bookingRequestPaymentsExpired(data);
  }

  @MessagePattern('getBookingDetailsByBooking')
  async getBookingDetailsByBookingNumber(bookingId: string) {
    return await this.bookingService.getBookingDetailsByBookingNumber(Number(bookingId));
  }

  @MessagePattern('getDirectOfflineBookingById')
  async getDirectOfflineBookingById(data: { bookingId: string }) {
    return await this.bookingService.getDirectOfflineBookingById(data?.bookingId);
  }

  @MessagePattern('getBookingDetailsByBookingNumber')
  async getBookingManulBookingId(_id: string) {
    return await this.bookingService.getBookingById(_id);
  }

  @MessagePattern('getManualBookingDetails')
  async getManualBookingDetailsByIds(bookingIds: string[]) {
    const results = await Promise.all(
      bookingIds.map((id) => this.bookingService.getBookingById(id)),
    );
    return results.filter((result) => result !== null);
  }

  @MessagePattern('getBookingCountsForProperties')
  async getBookingCountsForProperties(data: { propertyIds: Types.ObjectId[]; startDate: string; endDate: string }) {
    return await this.bookingService.getBookingCountsForProperties(data.propertyIds, data.startDate, data.endDate);
  }
}
