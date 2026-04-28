import { Injectable } from '@nestjs/common';
import { HostPlanSettingModel, UserDocument } from '@app/common/models';

import { Types } from 'mongoose';

@Injectable()
export class HostPlanSettingRepository {
  constructor(private readonly hostPlanSetting: HostPlanSettingModel) { }

  async getHostPlanSetting(hostRequestForm: Types.ObjectId) {
    return await this.hostPlanSetting.findOne({ hostRequestForm, status: true, deleted: false });
  }

  async getHostPlanSettingById(hostPlanSettingId: Types.ObjectId) {
    return await this.hostPlanSetting.findOne({ _id: hostPlanSettingId, status: true, deleted: false });
  }



  async getHostPlanSettingByHost(host: Types.ObjectId) {
    return await this.hostPlanSetting.findOne({ host, status: true, deleted: false });
  }

  async getHostPlanSettingByRazorpaySubscriptionId(razorpaySubscriptionId: string) {
    return await this.hostPlanSetting.findOne({ razorpaySubscriptionId });
  }

  async getAllHostPlanSettingsWithTokens() {
    const today = new Date();
    // today.setDate(today);

    const startOfDay = new Date(today);
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date(today);
    endOfDay.setHours(23, 59, 59, 999);

    return await this.hostPlanSetting.find({
      IsPaidHost: true,
      status: true,
      deleted: false,
      dueDate: {
        $gte: startOfDay,
        $lte: endOfDay,
      },
    });
  }

  async createHostPlanSetting(
    host: Types.ObjectId | null,
    hostRequestForm: Types.ObjectId | null,
    startDate: Date,
    billDate: Date,
    dueDate: Date,
    subscriptionAsPlans: any,
    subscriptionAsAddOns: any,
    channelManagerAsPlans: any,
    channelManagerAsAddOns: any,
    user: UserDocument,
    isTrialPeriod?: boolean,
    trialStartDate?: Date,
    trialEndDate?: Date,
    razorpaySubscriptionStatus?: string,
  ) {
    return await this.hostPlanSetting.create({
      createdBy: user._id,
      host: host || null,
      hostRequestForm,
      startDate,
      billDate,
      dueDate,
      subscriptionAsPlans,
      subscriptionAsAddOns,
      channelManagerAsPlans,
      channelManagerAsAddOns,
      isTrialPeriod: isTrialPeriod || false,
      trialStartDate: trialStartDate || null,
      trialEndDate: trialEndDate || null,
      trialAutoSubscriptionCreated: false,
      razorpaySubscriptionStatus: razorpaySubscriptionStatus || 'subscription.created',
    });
  }

  async updateHostPlanSetting(
    razorpaySubscriptionId: string,
    razorpaySubscriptionStatus: string,
    razorpaySubscriptionTimeline: object,
  ) {
    return await this.hostPlanSetting.updateOne(
      { razorpaySubscriptionId },
      {
        $set: {
          razorpaySubscriptionStatus,
        },
        $push: {
          razorpaySubscriptionTimelines: razorpaySubscriptionTimeline,
        },
      },
    );
  }

  async updateHostForHostPlanSetting(hostRequestForm: string, host: Types.ObjectId) {
    const res = await this.hostPlanSetting.findOneAndUpdate({ hostRequestForm: new Types.ObjectId(hostRequestForm) }, { $set: { host: host } }, { new: true });
    return res;
  }

  async updatePaymentForHostPlanSetting(
    razorpaySubscriptionId: string,
    razorpaySubscriptionPaymentId: string,
    razorpaySubscriptionPaymentData: object,
    razorpaySubscriptionPaymentStatus: string,
  ) {
    return await this.hostPlanSetting.updateOne(
      { razorpaySubscriptionId },
      {
        $set: {
          razorpaySubscriptionPaymentId,
          razorpaySubscriptionPaymentData,
          razorpaySubscriptionPaymentStatus,
        },
      },
    );
  }

  async updateCustomerForHostPlanSetting(
    razorpaySubscriptionId: string,
    customerId: string,
    customerData: object,
  ) {
    return await this.hostPlanSetting.updateOne(
      { razorpaySubscriptionId },
      {
        $set: {
          razorpayCustomer: {
            customerId,
            customerData,
          },
        },
      },
    );
  }

  async addTokenAndPaymentToHostPlanSetting(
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
    const attemptNumber = await this.getNextPaymentAttemptNumber(razorpaySubscriptionId);

    return await this.hostPlanSetting.updateOne(
      { razorpaySubscriptionId },
      {
        $push: {
          razorpayTokenAndPayments: {
            tokenId,
            tokenData,
            expiresAt,
            paymentId,
            paymentData,
            paymentStatus,
            paymentDate: new Date(),
            billingCycle,
            amount,
            attemptNumber,
          },
        },
      },
    );
  }

  async getActiveRecurringToken(razorpaySubscriptionId: string) {
    const hostPlanSetting = await this.hostPlanSetting.findOne({ razorpaySubscriptionId });
    if (!hostPlanSetting || !hostPlanSetting.razorpayTokenAndPayments) {
      return null;
    }

    // Get the most recent token (assuming the latest one is active)
    const sortedTokens = hostPlanSetting.razorpayTokenAndPayments
      .filter(tokenPayment => tokenPayment.tokenId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return sortedTokens[0] || null;
  }

  async getNextPaymentAttemptNumber(razorpaySubscriptionId: string): Promise<number> {
    const hostPlanSetting = await this.hostPlanSetting.findOne({ razorpaySubscriptionId });
    if (!hostPlanSetting || !hostPlanSetting.razorpayTokenAndPayments) {
      return 1;
    }
    return hostPlanSetting.razorpayTokenAndPayments.length + 1;
  }

  async addPropertyToPlan(_id: Types.ObjectId, propertyId: Types.ObjectId) {
    if (
      await this.hostPlanSetting.exists({
        _id,
        'propertiesUnderSubscription.propertyId': propertyId,
        validTo: null,
        status: true,
        deleted: false,
      })
    )
      throw new Error('Property already exists');
    return await this.hostPlanSetting.updateOne(
      { _id },
      { $push: { propertiesUnderSubscription: { propertyId, validFrom: new Date() } } },
    );
  }

  async addChannelManagerToPlan(_id: Types.ObjectId, propertyId: Types.ObjectId) {
    if (
      await this.hostPlanSetting.exists({
        _id,
        'propertiesUnderSubscription.propertyId': propertyId,
        validTo: null,
        status: true,
        deleted: false,
      })
    )
      throw new Error('Property already exists');
    return await this.hostPlanSetting.updateOne(
      { _id },
      { $push: { channelManagerUnderSubscription: { propertyId, validFrom: new Date() } } },
    );
  }

  async removeChannelManagerFromPlan(_id: Types.ObjectId, propertyId: Types.ObjectId) {
    return await this.hostPlanSetting.updateOne(
      {
        _id,
        'channelManagerUnderSubscription.propertyId': propertyId,
        validTo: { $ne: null },
        status: true,
        deleted: false,
      },
      { $set: { 'channelManagerUnderSubscription.$.validTo': new Date() } },
    );
  }

  async removePropertyFromPlan(_id: Types.ObjectId, propertyId: Types.ObjectId) {
    return await this.hostPlanSetting.updateOne(
      {
        _id,
        'propertiesUnderSubscription.propertyId': propertyId,
        validTo: { $ne: null },
        status: true,
        deleted: false,
      },
      { $set: { 'propertiesUnderSubscription.$.validTo': new Date() } },
    );
  }

  async getHostPlanSettingList(
    page: number,
    pageSize: number,
    host: Types.ObjectId,
    startDate: Date,
    dueDate: Date,
    billDate: Date,
    razorpaySubscriptionStatus: string,
    search?: string
  ) {
    const query: any = { status: true, deleted: false };

    if (host) query['host'] = host;

    if (billDate) {
      const startOfDay = new Date(billDate);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(billDate);
      endOfDay.setHours(23, 59, 59, 999);
      query['billDate'] = { $gte: startOfDay, $lte: endOfDay };
    }

    if (startDate) {
      const startOfDay = new Date(startDate);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(startDate);
      endOfDay.setHours(23, 59, 59, 999);
      query['startDate'] = { $gte: startOfDay, $lte: endOfDay };
    }

    if (dueDate) {
      const startOfDay = new Date(dueDate);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(dueDate);
      endOfDay.setHours(23, 59, 59, 999);
      query['dueDate'] = { $gte: startOfDay, $lte: endOfDay };
    }
    if (razorpaySubscriptionStatus) query['razorpaySubscriptionStatus'] = razorpaySubscriptionStatus;

    const pipeline: any[] = [
      { $match: query },
      {
        $lookup: {
          from: 'hostrequestforms',
          localField: 'hostRequestForm',
          foreignField: '_id',
          as: 'hostDetails',
        },
      },
    ];

    if (search) {
      const searchQuery = { $regex: search, $options: 'i' };
      pipeline.push({
        $match: {
          $or: [
            { 'hostDetails.formData.fullName': searchQuery },
            { 'hostDetails.formData.mobile': searchQuery },
            { 'hostDetails.formData.email': searchQuery },
          ],
        },
      });
    }

    pipeline.push(
      {
        $project: {
          _id: 0,
          id: '$_id',
          host: 1,
          hostRequestForm: { $first: '$hostDetails' },
          startDate: 1,
          billDate: 1,
          dueDate: 1,
          razorpaySubscription: 1,
          razorpaySubscriptionId: 1,
          razorpaySubscriptionData: 1,
          razorpaySubscriptionURL: 1,
          razorpaySubscriptionStatus: 1,
          razorpaySubscriptionTimelines: 1,
          propertiesUnderSubscription: 1,
        },
      },
      {
        $sort: { billDate: -1 }, // Sort latest first based on billDate or change to startDate if needed
      },
      {
        $facet: {
          metadata: [{ $count: 'totalCount' }],
          data: [{ $skip: (page - 1) * pageSize }, { $limit: pageSize }],
        },
      }
    );

    const requestedData = await this.hostPlanSetting.aggregate(pipeline);

    return {
      totalCount: requestedData[0].metadata[0]?.totalCount ?? 0,
      page,
      pageSize,
      data: requestedData[0].data,
    };
  }

  async updateHostPlanSettingAddOns(planSettingId: Types.ObjectId, addOns: any[]) {
    return this.hostPlanSetting.findOneAndUpdate(
      { _id: planSettingId },
      { $set: { subscriptionAsAddOns: addOns } },
      { new: true }
    );
  }

  async checkChannelManagerPurchased(host: Types.ObjectId) {
    const hostPlanSetting = await this.hostPlanSetting.findOne({
      host,
      status: true,
      deleted: false
    });

    if (!hostPlanSetting) {
      return false;
    }

    const result = hostPlanSetting.channelManagerAsPlans || [];
    return result.length > 0;
  }

  async checkChannelManagerPurchase(host: Types.ObjectId[]) {
    const hostPlanSetting = await this.hostPlanSetting.find({
      host: { $in: host },
      status: true,
      deleted: false
    });

    if (!hostPlanSetting || !hostPlanSetting.length) {
      return false;
    }


    const result = hostPlanSetting.map(plan => {

      const hasChannelManager = (plan.channelManagerAsPlans?.length > 0) || (plan.channelManagerAsAddOns?.length > 0);
      if (hasChannelManager) {
        return {
          hostId: plan.host,
          hasChannelManager: true
        };
      }
      return {
        hostId: plan.host,
        hasChannelManager: false
      };
    });

    return result;

  }

  async deactivateChannelManagerIfNoProperties(planSettingId: Types.ObjectId) {
    const hostPlanSetting = await this.hostPlanSetting.findOne({
      _id: planSettingId,
      status: true,
      deleted: false
    });

    if (!hostPlanSetting) {
      return;
    }
    if (!hostPlanSetting.propertiesUnderChannelManagerSubscription?.length) {

      await this.hostPlanSetting.findOneAndUpdate(
        { _id: planSettingId },
        {
          $set: {
            channelManagerAsAddOns: [],
            channelManagerAsPlans: []
          }
        },
        { new: true }
      );
    }
  }

  async updateHostPlanSettingPayPerBooking(planSettingId: Types.ObjectId) {
    return this.hostPlanSetting.findOneAndUpdate(
      { _id: planSettingId },
      { $set: { status: false, deleted: true } },
      { new: true }
    );
  }

  async updateHostPlanSettingChannelManager(planSettingId: Types.ObjectId, channelManagerAsPlans: any[], channelManagerAsAddOns: any[], razorpayAddOnId: string) {
    return this.hostPlanSetting.findOneAndUpdate(
      { _id: planSettingId },
      { $set: { channelManagerAsPlans, channelManagerAsAddOns, razorpayAddOnId } },
      { new: true }
    );
  }

  async updateHostPlanSettingRazorpayCustomer(hostPlanSettingId: Types.ObjectId, data: any) {
    return await this.hostPlanSetting.findOneAndUpdate({ _id: hostPlanSettingId }, { $set: data }, { new: true });
  }

  async updateHostPlanSettingPaymentLinkData(hostPlanSettingId: Types.ObjectId, paymentLinkData: object, paymentLinkStatus: string, paymentslink: string) {
    return await this.hostPlanSetting.findOneAndUpdate({ _id: hostPlanSettingId }, { $set: { razorpaySubscriptionData: paymentLinkData, razorpaySubscriptionStatus: paymentLinkStatus, razorpaySubscriptionURL: paymentslink } }, { new: true });
  }

  async updateHostPlanSettingSubscriptionPlan(hostPlanSettingId: Types.ObjectId, subscriptionPlanId: Types.ObjectId) {
    return await this.hostPlanSetting.findOneAndUpdate(
      { _id: hostPlanSettingId },
      { $set: { 'subscriptionAsPlans.0.subscriptionAsPlan': subscriptionPlanId } },
      { new: true }
    );
  }

  async getAllTrialEndingHosts(startDate: Date, endDate: Date) {
    return await this.hostPlanSetting.find({
      isTrialPeriod: true,
      IsPaidHost: true,
      trialAutoSubscriptionCreated: false,
      trialEndDate: {
        $gte: startDate,
        $lte: endDate,
      },
      status: true,
      deleted: false,
    });
  }

  async updateHostPlanTrialStatus(hostPlanSettingId: Types.ObjectId, updateData: any) {
    return await this.hostPlanSetting.findOneAndUpdate(
      { _id: hostPlanSettingId },
      { $set: updateData },
      { new: true }
    );
  }

  async getAllPaidHosts() {
    return await this.hostPlanSetting.find({
      IsPaidHost: true,
      status: true,
      deleted: false,
    });
  }

  async getDistinctIdsByIsPaidHost(isPaidHost: boolean): Promise<Types.ObjectId[]> {
    return await this.hostPlanSetting.distinct('_id', {
      IsPaidHost: isPaidHost,
      status: true,
      deleted: false,
    });
  }

  async updateHostPlanSettingIsPaidHost(host: Types.ObjectId, isPaidHost: boolean) {
    return await this.hostPlanSetting.findOneAndUpdate(
      { host: host },
      { $set: { IsPaidHost: isPaidHost } },
      { new: true }
    );
  }

  /**
   * Get active paid hosts who need recurring dues created
   * Finds hosts whose original signup date (day of month) matches the target day
   * @returns Array of active host plan settings
   */
  async   getActiveHostsForRecurringBilling() {
    return await this.hostPlanSetting.find({
      // host: new Types.ObjectId('690c82a559c09a529a3293ca'),
      IsPaidHost: true,
      status: true,
      deleted: false,
      isTrialPeriod: false,
    });
  }

  async addNotes(host: Types.ObjectId, notes: string) {
    return await this.hostPlanSetting.findOneAndUpdate(
      { host: host },
      { $set: { notes } },
      { new: true }
    );
  }

  async getNotes(host: Types.ObjectId) {
    const hostPlanSetting = await this.hostPlanSetting.findOne({ host: host, status: true, deleted: false });
    return hostPlanSetting?.notes || '';
  }
}
