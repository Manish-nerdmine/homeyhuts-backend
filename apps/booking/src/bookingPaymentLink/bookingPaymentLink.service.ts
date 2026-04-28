import { Injectable } from '@nestjs/common';

import { BookingPaymentLinkRespository } from './bookingPaymentLink.repository';
import { PaymentLinkStatus } from '@app/common';
import { CancelPaymentLinkDto, GetPaymentListDto } from './dto/getPaymentList.dto';
import { ObjectId } from 'mongodb';
import { RazorpayService } from '@app/common/razorpay/razorpay.service';

@Injectable()
export class BookingPaymentLinkService {
  constructor(
    private readonly bookingPaymentLinkRespository: BookingPaymentLinkRespository,
    private readonly razorpayService: RazorpayService,
  ) {}

  async updatePaymentLinkStatus(bookingId: string, paymentLinkStatus: PaymentLinkStatus) {
    return await this.bookingPaymentLinkRespository.updatePaymentLinkStatus(
      bookingId,
      paymentLinkStatus,
    );
  }

  async createPaymentLink(data: { bookingId: ObjectId; amount: number; paymentLinkData: any }) {
    return await this.bookingPaymentLinkRespository.createPaymentLink(data);
  }

  async getPaymentLinkList(getPaymentListDto: GetPaymentListDto) {
    return await this.bookingPaymentLinkRespository.getPaymentLinkList(getPaymentListDto);
  }

  async getPaymentLinkByBookingId(data: { bookingId: ObjectId }) {
    return await this.bookingPaymentLinkRespository.getPaymentLinkByBookingId(data);
  }

  async cancelPaymentLink(cancelPaymentLinkDto: CancelPaymentLinkDto) {
    const data = await this.bookingPaymentLinkRespository.getPaymentLinkById(
      cancelPaymentLinkDto.id,
    );

    if (data?.paymentLinkStatus === PaymentLinkStatus.CREATED) {
      await this.razorpayService.cancelPaymentLink((data?.paymentLinkData as any)?.id);
      await this.bookingPaymentLinkRespository.cancelPaymentLink(cancelPaymentLinkDto);

      return { message: 'Payment Link Cancelled!' };
    }

    return {
      message: `This payment link's status is ${data?.paymentLinkStatus}, so cannot cancelled!`,
    };
  }
}
