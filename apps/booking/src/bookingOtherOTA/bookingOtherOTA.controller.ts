import { Body, Controller, Delete, Get, Param, Post, Put, UseGuards } from '@nestjs/common';
import { MessagePattern } from '@nestjs/microservices';


import { BookingOtherOTAService } from './bookingOtherOTAservice';
import { CreateOtherOTABookingDto, UpdateBookingFromCMDto, AddNotesDto } from './dto/createBookingOtherOTA.dto';
import { Types } from 'mongoose';
import { ApiBody, ApiParam, ApiTags } from '@nestjs/swagger';
import { UpdatePayoutAmountDto } from './dto/updatePayoutAmount.dto';
import { PasscodeAuthGuard, CurrentUser, UserDocument } from '@app/common';
import { DeleteBookingComBookingsDto } from './dto/deleteBookingComBookings.dto';
import { RemoveStopSellDto } from './dto/removeStopSell.dto';
import { CancelBookingFromCMDto } from './dto/cancelBookingFromCM.dto';

@ApiTags('Other OTA Booking')
@Controller('other-ota-booking')
export class BookingOtherOTAController {
  constructor(private readonly bookingOtherOTAService: BookingOtherOTAService) { }


  @Get('/get-ota-booking-host')
  @UseGuards(PasscodeAuthGuard)
  async getOtaBookingHost(@CurrentUser() user: UserDocument) {
    return await this.bookingOtherOTAService.getOtaBookingHost(user);
  }

  @ApiParam({ type: String, name: '_id' })
  @Get('/:_id')
  async getOtherOtaBookingInfo(@Param('_id') _id: Types.ObjectId) {
    return await this.bookingOtherOTAService.getOtherOtaBookingInfo(_id);
  }



  @Put('/update-fees')
  @UseGuards(PasscodeAuthGuard)
  @ApiBody({ type: UpdatePayoutAmountDto })
  async updateUserPayoutDetails(@Body() updatePayoutAmountDto: UpdatePayoutAmountDto) {
    return await this.bookingOtherOTAService.updateUserPayoutDetails(updatePayoutAmountDto);
  }

  @Post('/add-notes')
  @UseGuards(PasscodeAuthGuard)
  @ApiBody({ type: AddNotesDto })
  async addNotes(@Body() addNotesDto: AddNotesDto) {
    return await this.bookingOtherOTAService.addNotes(new Types.ObjectId(addNotesDto.id), addNotesDto.notes);
  }

  @MessagePattern('createBookingFromCM')
  async createBookingFromChannelManager(createOtherOTABookingDto: CreateOtherOTABookingDto) {
    console.log(createOtherOTABookingDto, 'createOtherOTABookingDto');

    return await this.bookingOtherOTAService.createOtherOtaBookingFromCM(createOtherOTABookingDto);
  }

  @MessagePattern('cancelBookingFromCM')
  async cancelBookingFromChannelManager(cancelBookingData: {
    dates: string[];
    propertyId: Types.ObjectId;
    bookingId: string;
    legacyBookingId?: string;
  }) {
    const { dates, propertyId, bookingId, legacyBookingId } = cancelBookingData;

    return await this.bookingOtherOTAService.cancelOtherOtaBookingFromCM(
      dates,
      propertyId,
      bookingId,
      legacyBookingId,
    );
  }

  @MessagePattern('getOtherOtaBookingDetail')
  async getBookingDetail(_id: Types.ObjectId[]) {
    return await this.bookingOtherOTAService.getBookingDetail(_id);
  }

  @MessagePattern('updateBookingFromCM')
  async updateBookingFromCM(updateBookingFromCMDto: UpdateBookingFromCMDto) {
    return await this.bookingOtherOTAService.updateBookingFromCM(updateBookingFromCMDto);
  }


  @Put('update-booking-from-cm')
  @ApiBody({ type: UpdateBookingFromCMDto })
  async updateBookingFromCMHttp(@Body() updateBookingFromCMDto: UpdateBookingFromCMDto) {
    return await this.bookingOtherOTAService.updateBookingFromCM(updateBookingFromCMDto);
  }

  @Post('create-booking-from-cm')
  @ApiBody({ type: CreateOtherOTABookingDto })
  async createBookingFromCM(@Body() createOtherOTABookingDto: CreateOtherOTABookingDto) {
    return await this.bookingOtherOTAService.createOtherOtaBookingFromCM(createOtherOTABookingDto);
  }

  @Post('cancel-booking-from-cm')
  @ApiBody({ type: CancelBookingFromCMDto })
  async cancelBookingFromCM(@Body() cancelBookingData: CancelBookingFromCMDto) {
    console.log(cancelBookingData, 'cancelBookingData');
    const { dates, propertyId, bookingId, legacyBookingId } = cancelBookingData;
    return await this.bookingOtherOTAService.cancelOtherOtaBookingFromCM(
      dates,
      new Types.ObjectId(propertyId),
      bookingId,
      legacyBookingId,
    );
  }

  // Delete Booking.com bookings and optionally reopen other channels
  @Delete('delete-booking-com')
  @UseGuards(PasscodeAuthGuard)
  @ApiBody({ type: DeleteBookingComBookingsDto })
  async deleteBookingComBookings(@Body() dto: DeleteBookingComBookingsDto) {
    return await this.bookingOtherOTAService.deleteBookingComBookings(dto);
  }

  // Remove stop sell from Booking.com (reopen Booking.com)
  @Post('remove-stop-sell')
  @UseGuards(PasscodeAuthGuard)
  @ApiBody({ type: RemoveStopSellDto })
  async removeStopSell(@Body() dto: RemoveStopSellDto) {
    return await this.bookingOtherOTAService.removeStopSell(dto);
  }
}
