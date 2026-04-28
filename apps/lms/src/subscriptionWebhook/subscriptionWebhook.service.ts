import { Inject, Injectable } from '@nestjs/common';
import dayjs from 'dayjs';
import { ClientProxy } from '@nestjs/microservices';
import { ExpertContentService } from '../expertContent/expertContent.service';
import { AUTH_SERVICE, NOTIFICATIONS_SERVICE, SubscriptionStatus } from '@app/common';

import { LmsService } from '../lms.service';
//prettier-ignore
import {
   SubscriptionPaymentHistoryService
   } from '../subscriptionPaymentHistory/subscriptionPaymentHistory.service';
import { lastValueFrom } from 'rxjs';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class SubscriptionWebhookService {
  constructor(
    private readonly lmsService: LmsService,
    private readonly subscriptionPaymentHistoryService: SubscriptionPaymentHistoryService,
    @Inject(NOTIFICATIONS_SERVICE) private readonly notificationService: ClientProxy,
    @Inject(AUTH_SERVICE)
    private readonly authClient: ClientProxy,
    private readonly configService: ConfigService,
    private readonly expertContentService: ExpertContentService,
  ) {}

  async create(data: any) {
    const getSubscriptionDetail = await this.lmsService.getSubscriptionByOrderId(
      data?.payload?.payment?.entity?.order_id,
    );

    await this.subscriptionPaymentHistoryService.createSubscriptionPaymentHistory({
      paymentId: data?.payload?.payment?.entity?.id,
      paymentStatus: data?.payload?.payment?.entity?.status,
      paymentData: data,
      subscriptionId: getSubscriptionDetail?._id,
    });

    await this.lmsService.updateSubscription(getSubscriptionDetail?._id, {
      paymentData: data,
      paymentId: data?.payload?.payment?.entity?.id,
      paymentMode: data?.payload?.payment?.entity?.method,
    });

    switch (data.event) {
      case 'payment.authorized':
      case 'payment.captured':
        this.lmsService.updateSubscription(getSubscriptionDetail?._id, {
          paymentData: data,
          subscriptionStatus: SubscriptionStatus.SUCCESS,
          paymentStatus: data?.payload?.payment?.entity?.status,
          subscriptionDate: new Date(),
        });

        // User Details
        const context = await this.authClient.send('getUserById', getSubscriptionDetail?.userId);
        const userDetails = await lastValueFrom(context);

        const contextData = {
          toMail: userDetails?.email,
          fullName: `${userDetails.firstName} ${userDetails.lastName}`,
          userEmail: userDetails?.email,
          subscriptionDate: dayjs(new Date()).format('YYYY-MM-DD'),
        };

        // send mail to guest for boost pro subscription
        const boostProEmail = this.notificationService.send('triggerActivity', {
          activity: 'BOOST_PRO_SUBSCRIPTION_CONFIRMATION',
          context: contextData,
        });
        await lastValueFrom(boostProEmail);

        let contextDataForExpert: any = {};
        if (getSubscriptionDetail?.preferredLanguage === 'english') {
          const expertContent = await this.expertContentService.getByCode('ENGLISH');
          contextDataForExpert = {
            ...contextData,
            toMail: expertContent.email,
            expertName: expertContent?.name,
            preferedLanguage: getSubscriptionDetail?.preferredLanguage
          };
        } else {
          if (getSubscriptionDetail?.preferredLanguage === 'hindi') {
            const expertContent = await this.expertContentService.getByCode('HINDI');
           // eslint-disable-next-line @typescript-eslint/no-unused-vars
            contextDataForExpert = {
              ...contextData,
              toMail: expertContent.email,
              expertName: expertContent?.name,
              preferedLanguage: getSubscriptionDetail?.preferredLanguage
            };
          }
        }
        const expertMails = this.notificationService.send('triggerActivity', {
          activity: 'BOOST_PRO_SUBSCRIPTION_CONFIRMATION_LANGUAGE',
          context: contextDataForExpert,
        });
        await lastValueFrom(expertMails);
        break;
      case 'payment.failed':
        this.lmsService.updateSubscription(getSubscriptionDetail?._id, {
          paymentData: data,
          subscriptionStatus: SubscriptionStatus.FAILED,
          paymentStatus: data?.payload?.payment?.entity?.status,
        });
        break;
    }

    return {
      status: 'success',
      message: 'Webhook received successfully',
    };
  }
}
