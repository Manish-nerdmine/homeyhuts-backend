import {
  BadRequestException,
  Inject,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import { LmsRespository } from './lms.repository';
import { CreateSubscriptionDto } from './dto/createSubscription.dto';
import { lastValueFrom } from 'rxjs';
import { ClientProxy } from '@nestjs/microservices';
import {
  AUTH_SERVICE,
  BOOKING_SERVICE,
  SubscriptionDocumentType,
  SubscriptionStatus,
  UserDocument,
} from '@app/common';
//prettier-ignore
import { 
  SubscriptionCommissionService
 } from './subscriptionCommission/subscriptionCommission.service';
import { GetSubscriptionAmountDto } from './dto/getSubscriptionAmount.dto';
import { Types } from 'mongoose';
import { RazorpayService } from '@app/common/razorpay/razorpay.service';
import dayjs from 'dayjs';
import { GetSubscriptionsDto } from './dto/getSubscriptions.dto';
import { GetSubscriptionTransactionsDto } from './dto/getSubscriptionTransactions.dto';
import { LmsPromocodeService } from './lmsPromoCode/lmsPromoCode.service';

@Injectable()
export class LmsService {
  constructor(
    @Inject(BOOKING_SERVICE)
    private readonly bookingClient: ClientProxy,
    @Inject(AUTH_SERVICE)
    private readonly authClient: ClientProxy,
    private readonly lmsPromocodeService: LmsPromocodeService,
    private readonly lmsRespository: LmsRespository,
    private readonly subscriptionCommissionService: SubscriptionCommissionService,
    private readonly razorpayService: RazorpayService,
  ) {}

  async createSubscription(user, createSubscriptionDto: CreateSubscriptionDto) {
    const subscriptionCheck = await this.lmsRespository.findOne({
      userId: user?._id,
      status: true,
    });

    if (subscriptionCheck?.subscriptionStatus === SubscriptionStatus.SUCCESS) {
      throw new UnprocessableEntityException('User Already have Subscription!');
    }

    if (subscriptionCheck?.orderData) {
      const checkPaymentStatus = await this.razorpayService.getPaymentDataByOrderId(
        subscriptionCheck?.orderData?.id,
      );
      if (
        checkPaymentStatus?.items.length > 0 &&
        checkPaymentStatus.items[0].status === 'captured'
      ) {
        return await this.updateSubscription(subscriptionCheck?._id, {
          subscriptionStatus: SubscriptionStatus.SUCCESS,
        });
      } else {
        await this.updateSubscription(subscriptionCheck?._id, {
          status: false,
        });
      }
    }

    let promoCodeId;
    if (createSubscriptionDto?.promoCode) {
      promoCodeId = await this.lmsPromocodeService.getPromoCodeLms(
        createSubscriptionDto?.promoCode,
      );
    }

    const subscriptionDetail = {
      userId: user?._id,
      contactDetail: createSubscriptionDto?.contactDetail,
      preferredLanguage: createSubscriptionDto?.preferredLanguage,
      promoCodeId: promoCodeId?._id,
    };

    const contextDatas = this.bookingClient.send('getMasterCommissions', subscriptionDetail);
    const commissions = await lastValueFrom(contextDatas);

    const priceData = await this.getSubscriptionAmount({
      promoCode: createSubscriptionDto?.promoCode,
    });

    let commissionAmount = 0.0;
    let commissionDetail: any;

    // commissions.forEach((CommissionData) => {
    //   if (CommissionData?.code === 'razorpay') {
    //     if (CommissionData?.isPercentage) {
    //       commissionAmount +=
    //         (Number(priceData?.totalAmount) / 100) * Number(CommissionData?.value);
    //       commissionDetail = CommissionData;
    //     } else {
    //       commissionAmount += Number(CommissionData?.value);
    //       commissionDetail = CommissionData;
    //     }
    //   }
    // });

    const subscriptionDetails = await this.lmsRespository.createSubscription({
      subscriptionDetail,
      priceData,
      // commissionAmount,
    });

    // await this.subscriptionCommissionService.createSubscriptionCommission({
    //   amount: commissionAmount,
    //   value: commissionDetail?.value,
    //   isPercentage: commissionDetail?.isPercentage,
    //   commissionId: commissionDetail?._id,
    //   subscriptionId: subscriptionDetails?._id,
    // });

    const order = await this.razorpayService.createOrder(Number(priceData?.totalAmount), 'INR', {
      subscriptionId: String(subscriptionDetails?._id),
      subscriptionNo: String(subscriptionDetails?.subscriptionId),
      formattedSubscriptionId: subscriptionDetails?.formattedSubscriptionId,
      preferredLanguage: createSubscriptionDto?.preferredLanguage,
      commissionAmount: commissionAmount,
      promoAmount: priceData?.promoAmount,
      totalPrice: priceData?.totalAmount,
      userId: String(user?._id),
    });

    await this.updateSubscription(subscriptionDetails?._id, { orderData: order });

    return {
      subscriptionId: subscriptionDetails?._id,
      formattedSubscriptionId: subscriptionDetails?.formattedSubscriptionId,
      orderId: order.id,
    };
  }

  async getSubscriptionAmount(getSubscriptionAmountDto: GetSubscriptionAmountDto) {
    const strikeThroughAmount = 11990;
    const subscriptionAmount = 4999;
    const taxPercent = 18;
    const subscriptionAmountExlTax = subscriptionAmount / ((100 + taxPercent) / 100);

    if (getSubscriptionAmountDto?.promoCode) {
      const promoCodeId = await this.lmsPromocodeService.getPromoCodeLms(
        getSubscriptionAmountDto?.promoCode,
      );
      if (promoCodeId != null) {
        const promoAmount = subscriptionAmount * (promoCodeId?.discounts / 100);
        const totalAmount = subscriptionAmount - promoAmount;
        return {
          subscriptionAmount,
          promoAmount,
          totalAmount,
          strikeThroughAmount,
          subscriptionAmountExlTax,
          taxPercent,
        };
      }
      throw new BadRequestException('PromoCode is not matched');
    }
    return {
      subscriptionAmount,
      totalAmount: subscriptionAmount,
      strikeThroughAmount,
      subscriptionAmountExlTax,
      taxPercent,
    };
  }

  async updateSubscription(_id: Types.ObjectId, data: Partial<SubscriptionDocumentType>) {
    return await this.lmsRespository.updateSubscription(_id, data);
  }

  async getSubscriptionByOrderId(orderId: string) {
    return await this.lmsRespository.getSubscriptionByOrderId(orderId);
  }

  async getSubscriptionDetail(user: UserDocument) {
    const context = this.authClient.send('getUserById', user?._id);
    const userDetails = await lastValueFrom(context);

    const getUserDetail = await this.lmsRespository.findOne({ userId: user?._id, status: true });
    const isHostOrOwner = ['HHHost', 'property_owner'].includes(userDetails.userSubType.code);

    if (!getUserDetail && !isHostOrOwner) {
      return {
        status: 200,
        isUserSubscribed: false,
      };
    }

    if (isHostOrOwner && !getUserDetail) {
      return {
        status: 200,
        isUserSubscribed: true,
      };
    }

    if (isHostOrOwner && !getUserDetail?.orderData?.id) {
      return {
        status: 200,
        isUserSubscribed: true,
      };
    }

    const checkPaymentStatus = await this.razorpayService.getPaymentDataByOrderId(
      getUserDetail?.orderData?.id,
    );

    if (checkPaymentStatus?.items.length > 0 && checkPaymentStatus.items[0].status === 'captured') {
      const updateSubscription = await this.updateSubscription(getUserDetail?._id, {
        subscriptionStatus: SubscriptionStatus.SUCCESS,
      });

      if (updateSubscription) {
        const result = await this.lmsRespository.findOne({
          userId: user?._id,
          status: true,
        });
        return {
          ...result,
          isUserSubscribed: true,
        };
      } else {
        throw new BadRequestException('Subscription Status not updated');
      }
    }

    if (isHostOrOwner) {
      return {
        status: 200,
        isUserSubscribed: true,
      };
    }

    return {
      status: 200,
      isUserSubscribed: false,
    };
    // // throw new BadRequestException(
    // //   'Your payment is not received yet,please contact customer support',
    // // );
  }

  async getAllSubscriptions(getSubscriptionsDto: GetSubscriptionsDto) {
    return await this.lmsRespository.findAll(getSubscriptionsDto);
  }

  async extendLiveSupportDate({
    subscriptionId,
    toDate,
  }: {
    subscriptionId: number;
    toDate: string;
  }) {
    const data = await this.lmsRespository.findOne({ subscriptionId });

    const alteredData = {
      liveSupportDates: {
        ...data?.liveSupportDates,
        to: dayjs(toDate).format(),
        extendHistory: [
          ...(data?.liveSupportDates?.extendHistory || []),
          {
            from: data?.liveSupportDates?.from,
            to: dayjs(toDate).format(),
            extendedAt: new Date(),
          },
        ],
      },
    };

    return await this.lmsRespository.findOneAndUpdate({ subscriptionId }, alteredData);
  }

  async changePreferredLanguage({ subscriptionId, preferredLanguage }) {
    return await this.lmsRespository.findOneAndUpdate({ subscriptionId }, { preferredLanguage });
  }

  async getSubscriptionTransactions(
    user: UserDocument,
    getSubscriptionTransactionsDto: GetSubscriptionTransactionsDto,
  ) {
    return await this.lmsRespository.getSubscriptionTransactions(
      user,
      getSubscriptionTransactionsDto,
    );
  }

  async checkUserSubscription(user: UserDocument) {
    const getUserSubscription = await this.lmsRespository.findOne({
      userId: user?._id,
      status: true,
    });

    if (!getUserSubscription) {
      return false;
    }

    return true;
  }
}
