import { Controller, Get, UseGuards, Query, Param, Put } from '@nestjs/common';

import { Types } from 'mongoose';
import { ApiTags } from '@nestjs/swagger';
import { AdminAuthGuard, PasscodeAuthGuard } from '@app/common';
import { BookingPaymentLinkService } from './bookingPaymentLink.service';
import { CancelPaymentLinkDto, GetPaymentListDto } from './dto/getPaymentList.dto';

@ApiTags('PaymentLink')
@Controller('payment-link')
export class BookingPaymentLinkController {
  constructor(private readonly BookingPaymentLinkService: BookingPaymentLinkService) {}

  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  @Get()
  async getAllPaymentLinks(@Query() getPaymentListDto: GetPaymentListDto) {
    return await this.BookingPaymentLinkService.getPaymentLinkList(getPaymentListDto);
  }

  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  @Put(`/cancel/:id`)
  async cancelPaymentLink(@Param() cancelPaymentLinkDto: CancelPaymentLinkDto) {
    return await this.BookingPaymentLinkService.cancelPaymentLink(cancelPaymentLinkDto);
  }
}
