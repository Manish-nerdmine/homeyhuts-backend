import { Injectable } from '@nestjs/common';
import { HostRequestFormModel, RequestFormStatus } from '@app/common';

import { Types } from 'mongoose';

@Injectable()
export class HostRequestFormRepository {
  constructor(private readonly hostRequestForm: HostRequestFormModel) { }

  async getHostRequestForm(_id: Types.ObjectId) {
    return await this.hostRequestForm.findOne(
      { _id },
      {
        _id: 1,
        user: 1,
        formStatus: 1,
        planType: 1,
        formData: 1,
        originalFormData: 1,
        modifiedAt: 1,
        modifiedBy: 1,
        notes: 1,
        userMetadata: 1,
        otpVerified: 1,
        createdAt: 1,
        updatedAt: 1,
        createdBy: 1,
        updatedBy: 1,
        IsPaidHost: 1,
      },
    );
  }

  async createHostRequestForm(
    user: Types.ObjectId,
    planType: string,
    formData: object,
    userMetadata: object,
    otp: string,
  ) {
    return await this.hostRequestForm.create({
      user: user,
      formStatus: RequestFormStatus.INITIATED,
      planType: planType,
      formData: formData,
      originalFormData: { planType: planType, ...formData },
      userMetadata: userMetadata,
      otp: otp,
    });
  }

  async verifyHostRequestForm(id: Types.ObjectId, otp: string) {
    return await this.hostRequestForm.findOne({
      _id: id,
      otp: otp,
      status: true,
      deleted: false,
    });
  }

  async updateHostRequestForm(id: Types.ObjectId, data: object) {
    return this.hostRequestForm.updateOne({ _id: id }, data);
  }

  async updateHostRequestFormNote(_id: Types.ObjectId, note: string, user: Types.ObjectId) {
    return await this.hostRequestForm.updateOne(
      { _id },
      {
        $push: { notes: { note: note, createdBy: user } },
        $set: { updatedBy: user, updatedAt: new Date() },
      },
    );
  }

  async checkHostRequestedAlready(user: Types.ObjectId) {
    console.log('user', user);
    return await this.hostRequestForm.findOne({
      user: user,
      // formStatus: { $nin: [RequestFormStatus.INITIATED, RequestFormStatus.REJECTED] },
      status: true,
      deleted: false,
    });
  }

  async getAllRequest(
    planType: string,
    page: number,
    pageSize: number,
    formStatus?: string,
    search?: string,
  ) {
    const searchQuery = { $regex: `${search}`, $options: 'i' };
    const matchQuery: any = {
      planType: planType,
      status: true,
      deleted: false,
    };

    // Only add formStatus to match query if it's not 'all'
    if (formStatus) {
      switch (formStatus) {
        case 'ACCOUNT_CREATED':
          // Account created - user submitted form and/or verified OTP
          matchQuery.user = { $exists: true, $ne: null };
          matchQuery.otpVerified = true;
          break;

        case 'LISTING_PENDING':
          // Listed pending - user has HH Host status but not started listing
          matchQuery.IsListing = false;
          matchQuery.formStatus = RequestFormStatus.APPROVED;
          break;

        case 'LISTING_COMPLETE':
          // Listing complete - user has created listing and submitted for publishing
          matchQuery.IsListing = true;
          break;

        case 'BILLING_STARTED':
          // Billing started - after 14 days of trial, user has started paid subscription
          const fourteenDaysAgo = new Date();
          fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);
          matchQuery.ActivationDate = { $lte: fourteenDaysAgo };
          break;

        default:
          // For other standard form statuses
          matchQuery.formStatus = formStatus;
          break;
      }
    }

    // Add search conditions if search parameter exists
    if (search) {
      matchQuery.$or = [
        { 'formData.fullName': searchQuery },
        { 'formData.mobile': searchQuery },
        { 'formData.email': searchQuery },
      ];
    }

    const requestedData = await this.hostRequestForm.aggregate([
      {
        $match: matchQuery,
      },
      {
        $project: {
          _id: 0,
          id: '$_id',
          user: 1,
          formStatus: 1,
          planType: 1,
          formData: 1,
          modifiedAt: 1,
          modifiedBy: 1,
          userMetadata: 1,
          IsListing: 1,
          IsChannelManagerActivated: 1,
          ActivationDate: 1,
          createdAt: 1,
          updatedAt: 1,
          IsPaidHost: 1,
        },
      },
      {
        $sort: { createdAt: -1 },
      },
      {
        $facet: {
          metadata: [{ $count: 'totalCount' }],
          data: [{ $skip: (page - 1) * pageSize }, { $limit: pageSize }],
        },
      },
    ]);
    return {
      totalCount: requestedData[0].metadata[0]?.totalCount ?? 0,
      page,
      pageSize,
      data: requestedData[0].data,
    };
  }

  async getHostRequestFormByUser(user: Types.ObjectId) {
    return await this.hostRequestForm.findOne(
      { user: user, formStatus: RequestFormStatus.APPROVED, status: true, deleted: false },
      {
        _id: 1,
        user: 1,
        formStatus: 1,
        planType: 1,
        formData: 1,
        IsPaidHost: 1,
      },
    );
  }

  async getHostRequestFormByUserId(userId: Types.ObjectId) {
    return await this.hostRequestForm.findOne({ user: userId, status: true, deleted: false });
  }
  async getHostFromByPhone(phone: string, otp: string) {
    return await this.hostRequestForm.findOneAndUpdate({ 'formData.mobile': phone }, { $set: { otp: otp } });
  }

  async getHostRequestFormByUsers(users: Types.ObjectId[]) {
    const hostRequestForm = await this.hostRequestForm.find(
      {
        user: { $in: users },
        status: true,
        deleted: false
      },
      {
        planType: 1,
        user: 1,
      }
    );
    return hostRequestForm;
  }

  async getHostRequestFormEmailAndPhone(email?: string, phone?: string) {
    return await this.hostRequestForm.findOne({
      $or: [{ 'formData.email': email }, { 'formData.mobile': phone }],
      status: true,
      deleted: false,
    });
  }

  async updatePaymentLinkData(id: Types.ObjectId, paymentLinkData: object) {
    return await this.hostRequestForm.updateOne({ _id: id }, { $set: { paymentLinkData: paymentLinkData } });
  }

  async getHostRequestFormByUserIdAndPlanType(_id: Types.ObjectId, planType: string) {
    return await this.hostRequestForm.findOneAndUpdate({ _id: _id, planType: planType }, { $set: { planType: planType } });

  }

  async updateHostRequestFormByUserId(userId: Types.ObjectId, data: object) {
    return await this.hostRequestForm.updateOne({ user: userId }, data);
  }

  async addNotificationLog(
    id: Types.ObjectId,
    logEntry: {
      sent_at: Date;
      type: string;
      channel: string;
      status: string;
      error?: string;
    }
  ) {
    return await this.hostRequestForm.updateOne(
      { _id: id },
      { $push: { notificationLog: logEntry } }
    );
  }
}