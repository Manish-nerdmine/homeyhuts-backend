import { Injectable, Inject } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';

import { last, lastValueFrom } from 'rxjs';

import { Types } from 'mongoose';

import { HostPlanSettingRepository, HostDueRepository, AUTH_SERVICE, DueStatus } from '@app/common';

@Injectable()
export class HostItYourselfWebhookService {
  constructor(
    @Inject('HostItYourselfRepositories')
    private readonly repositories: {
      hostPlanSettingRepository: HostPlanSettingRepository;
      hostDueRepository: HostDueRepository;
    },
    @Inject(AUTH_SERVICE) private readonly authService: ClientProxy,
  ) { }

  async hostSettingByWebhookUpdate(
    razorpaySubscriptionId: string,
    razorpaySubscriptionStatus: string,
    razorpaySubscriptionTimeline: object,
  ) {
    return await this.repositories.hostPlanSettingRepository.updateHostPlanSetting(
      razorpaySubscriptionId,
      razorpaySubscriptionStatus,
      razorpaySubscriptionTimeline,
    );
  }

  async hostSettingPaymentByWebhookUpdate(
    razorpaySubscriptionId: string,
    razorpaySubscriptionPaymentId: string,
    razorpaySubscriptionPaymentData: object,
    razorpaySubscriptionPaymentStatus: string,
  ) {
    return await this.repositories.hostPlanSettingRepository.updatePaymentForHostPlanSetting(
      razorpaySubscriptionId,
      razorpaySubscriptionPaymentId,
      razorpaySubscriptionPaymentData,
      razorpaySubscriptionPaymentStatus,
    );
  }

  async hostSettingCustomerUpdate(
    razorpaySubscriptionId: string,
    customerId: string,
    customerData: object,
  ) {
    return await this.repositories.hostPlanSettingRepository.updateCustomerForHostPlanSetting(
      razorpaySubscriptionId,
      customerId,
      customerData,
    );
  }

  async hostSettingTokenAndPaymentUpdate(
    razorpaySubscriptionId: string,
    tokenId: string,
    tokenData: object,
    tokenType: string = 'recurring',
    paymentId?: string,
    paymentData?: object,
    paymentStatus?: string,
    billingCycle?: string,
    amount?: number,
    errorMessage?: string,
    expiresAt?: Date,
  ) {
    return await this.repositories.hostPlanSettingRepository.addTokenAndPaymentToHostPlanSetting(
      razorpaySubscriptionId,
      tokenId,
      tokenData,
      tokenType,
      paymentId,
      paymentData,
      paymentStatus,
      billingCycle,
      amount,
      errorMessage,
      expiresAt,
    );
  }

  async hostSettingHostUserUpdate(razorpaySubscriptionId: string, host: Types.ObjectId) {
    return await this.repositories.hostPlanSettingRepository.updateHostForHostPlanSetting(
      razorpaySubscriptionId,
      host,
    );
  }

  async updateHostId(razorpaySubscriptionId: string, host: Types.ObjectId) {
    return await this.repositories.hostDueRepository.updateHostId(razorpaySubscriptionId, host);
  }

  async getHost(user: Types.ObjectId) {

    return await lastValueFrom(this.authService.send('get-host-by-user', user));
  }

  async updateUserAsHost(_id: Types.ObjectId, planType: string) {
    const hostUserSubType = await lastValueFrom(
      this.authService.send('get-host-user-sub-type', {}),
    );
    await lastValueFrom(this.authService.send('update-host-user', { _id, planType }))
    return await lastValueFrom(
      this.authService.send('update-user-role', { _id, userSubTypeId: hostUserSubType._id, userType: hostUserSubType.userType }),
    );
  }

  async updateUserAsPropertyOwner(_id: Types.ObjectId) {
    const hostUserSubType = await lastValueFrom(
      this.authService.send('get-property-owner-user-sub-type', {}),
    );
    await lastValueFrom(this.authService.send('update-host-user', { _id, planType: "HH_MANAGED" }))
    return await lastValueFrom(
      this.authService.send('update-user-role', { _id, userSubTypeId: hostUserSubType._id, userType: hostUserSubType.userType }),
    );
  }

  async updateHostDuePayment(
    hostPlanSetting: Types.ObjectId,
    dueStatus: string,
    paymentId: string,
    paymentDate: Date,
    paymentData: object,
    paymentStatus: string,
  ) {
    return await this.repositories.hostDueRepository.updateHostDue(
      hostPlanSetting,
      dueStatus,
      paymentId,
      paymentDate,
      paymentData,
      paymentStatus,
    );
  }

  async getLatestHostDue(_id: Types.ObjectId) {
    return await this.repositories.hostDueRepository.getLatestHostDue(_id);
  }

  async getLatestHostDueByRazorpaySubscriptionId(razorpaySubscriptionId: string) {
    return await this.repositories.hostDueRepository.getLatestHostDueByRazorpaySubscriptionId(razorpaySubscriptionId);
  }

  async getHostDueById(id: Types.ObjectId | string) {
    return await this.repositories.hostDueRepository.getHostDueById(new Types.ObjectId(id));
  }

  async processManualPayment(paymentLinkEntity: any) {
    const { id: paymentLinkId, status } = paymentLinkEntity;
    const { dueId, type } = paymentLinkEntity.notes;

    if (type !== 'MANUAL_DUE_PAYMENT' || !dueId) {
      console.log('Not a manual due payment or missing dueId');
      return;
    }

    if (status !== 'paid') {
      console.log(`Payment link ${paymentLinkId} is not paid, status: ${status}`);
      return;
    }

    const due = await this.repositories.hostDueRepository.getHostDueById(new Types.ObjectId(dueId));
    if (!due) {
      console.error(`HostDue not found for id: ${dueId}`);
      return;
    }

    if (due.dueStatus === DueStatus.PAID) {
      console.log(`HostDue ${dueId} is already paid`);
      return;
    }

    // Update Due Status
    await this.repositories.hostDueRepository.updateHostDue(
      due._id,
      DueStatus.PAID,
      paymentLinkId, // Storing payment link ID as ref
      new Date(),
      paymentLinkEntity,
      status,
    );

    // Log success
    console.log(`Manual payment processed for due: ${dueId}`);
  }
}
