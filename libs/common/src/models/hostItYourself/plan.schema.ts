import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import * as mongoose from 'mongoose';

import {
  AbstractAdminDocument,
  SubscriptionPlan,
  SubscriptionTenure,
  SubscriptionPriceRule,
  ChannelManagerPlan,
  ChannelManagerTenure,
  ChannelManagerPriceRule,
} from '@app/common';

export enum RazorpayPlanTenureType {
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  YEARLY = 'yearly',
}

@Schema({ timestamps: true })
export class RazorpayItem extends AbstractAdminDocument {
  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: Number, required: true })
  amount: number;

  @Prop({ type: String, required: true })
  currency: string;

  @Prop({ type: Object, required: true })
  description: string;
}

export const RazorpayItemSchema = SchemaFactory.createForClass(RazorpayItem);

@Schema({ timestamps: true })
export class RazorpayPlan extends AbstractAdminDocument {
  @Prop({
    type: String,
    enum: Object.values(RazorpayPlanTenureType),
    default: RazorpayPlanTenureType.MONTHLY,
  })
  period: string;

  @Prop({ type: Number, required: true })
  interval: number;

  @Prop({ type: RazorpayItemSchema, required: true })
  item: RazorpayItem;
}

export const RazorpayPlanSchema = SchemaFactory.createForClass(RazorpayPlan);

@Schema({ timestamps: true })
export class RazorpayAddOn extends AbstractAdminDocument {
  @Prop({ type: String, unique: true, required: true })
  razorpayAddOnId: string;

  @Prop({ type: Number, required: true })
  quantity: number;

  @Prop({ type: RazorpayItemSchema, required: true })
  item: RazorpayItem;
}

export const RazorpayAddOnSchema = SchemaFactory.createForClass(RazorpayAddOn);

@Schema({ timestamps: true })
export class SubscriptionAsPlan extends AbstractAdminDocument {
  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'SubscriptionPlan', required:  true })
  subscriptionPlan?: SubscriptionPlan;

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'SubscriptionTenure' })
  subscriptionTenure: SubscriptionTenure;

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'SubscriptionPriceRule' })
  subscriptionPriceRule: SubscriptionPriceRule;

  @Prop({ type: RazorpayPlanSchema, required: false })
  razorpayPlan: RazorpayPlan;

  @Prop({ type: String, unique: false, required: false })
  razorpayPlanId?: string;

  @Prop({ type: Object, required: false })
  razorpayPlanData?: object;
}

export const SubscriptionAsPlanSchema = SchemaFactory.createForClass(SubscriptionAsPlan);

export type SubscriptionAsPlanSchemaType = SubscriptionAsPlan & mongoose.Document;

export interface SubscriptionAsPlanModel extends mongoose.Model<SubscriptionAsPlan> {
  getActive(): Promise<SubscriptionAsPlan[]>;
}

SubscriptionAsPlanSchema.statics.getActive = async function (): Promise<SubscriptionAsPlan[]> {
  return this.find({ status: true, deleted: false });
};

@Schema({ timestamps: true })
export class ChannelManagerAsPlan extends AbstractAdminDocument {
  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'ChannelManagerPlan', required: true })
  channelManagerPlan: ChannelManagerPlan;

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'ChannelManagerTenure', required: true })
  channelManagerTenure: ChannelManagerTenure;

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'ChannelManagerPriceRule', required: true })
  channelManagerPriceRule: ChannelManagerPriceRule;

  @Prop({ type: RazorpayPlanSchema, required: false })
  razorpayPlan: RazorpayPlan;

  @Prop({ type: String, unique: true, required: false })
  razorpayPlanId?: string;

  @Prop({ type: Object })
  razorpayPlanData?: object;
}

export const ChannelManagerAsPlanSchema = SchemaFactory.createForClass(ChannelManagerAsPlan);

export type ChannelManagerAsPlanSchemaType = ChannelManagerAsPlan & mongoose.Document;

export interface ChannelManagerAsPlanModel extends mongoose.Model<ChannelManagerAsPlan> {
  getActive(): Promise<ChannelManagerAsPlan[]>;
}

ChannelManagerAsPlanSchema.statics.getActive = async function (): Promise<ChannelManagerAsPlan[]> {
  return this.find({ status: true, deleted: false });
};
