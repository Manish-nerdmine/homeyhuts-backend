import { Injectable } from '@nestjs/common';
import { SubscriptionAsPlanModel, ChannelManagerAsPlanModel, UserDocument } from '@app/common/models';

import { Types } from 'mongoose';

@Injectable()
export class SubscriptionAsPlanRepository {
  constructor(private readonly subscriptionAsPlan: SubscriptionAsPlanModel) {}

  async getSubscriptionAsPlan(subscriptionPlan: Types.ObjectId, subscriptionTenure: Types.ObjectId) {
    return await this.subscriptionAsPlan.findOne({ subscriptionPlan, subscriptionTenure });
  }

  async createSubscriptionAsPlan(subscriptionPlan: Types.ObjectId, subscriptionPlanTenure: Types.ObjectId, subscriptionPlanPriceRule: Types.ObjectId, user: UserDocument) {
    return await this.subscriptionAsPlan.create({ createdBy: user._id, subscriptionPlan, subscriptionPlanTenure, subscriptionPlanPriceRule, });
  }

  async getSubscriptionAsPlanById(id: Types.ObjectId) {
    return await this.subscriptionAsPlan.findOne({ subscriptionPlan: id });
  }
}

@Injectable()
export class ChannelManagerAsPlanRepository {
  constructor(private readonly channelManagerAsPlan: ChannelManagerAsPlanModel) {}

  async getChannelManagerAsPlan(channelManagerPlan: Types.ObjectId, channelManagerTenure: Types.ObjectId) {
    return await this.channelManagerAsPlan.findOne({ channelManagerPlan, channelManagerTenure });
  }

  async createChannelManagerAsPlan(channelManagerPlan: Types.ObjectId, channelManagerTenure: Types.ObjectId, channelManagerPriceRule: Types.ObjectId, user: UserDocument) {
    return await this.channelManagerAsPlan.create({ createdBy: user._id, channelManagerPlan, channelManagerTenure, channelManagerPriceRule});
  }
}
