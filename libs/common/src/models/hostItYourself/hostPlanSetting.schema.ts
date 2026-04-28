import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import * as mongoose from 'mongoose';

import {
  AbstractAdminDocument,
  HostRequestForm,
  SubscriptionAsPlan,
  SubscriptionPlan,
  SubscriptionTenure,
  SubscriptionPriceRule,
  ChannelManagerAsPlan,
  ChannelManagerPlan,
  ChannelManagerTenure,
  ChannelManagerPriceRule,
  RazorpaySubscriptionStatus,
} from '@app/common';

@Schema({ timestamps: true })
export class HostSubscriptionAsPlan extends AbstractAdminDocument {
  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'SubscriptionAsPlan', required: true })
  subscriptionAsPlan: SubscriptionAsPlan;

  @Prop({ type: Date, required: true })
  validFrom: Date;

  @Prop({ type: Date, required: false, default: null })
  validTo: Date | null;

  @Prop({ type: Boolean, required: false, default: false })
  expired: boolean;

  @Prop({ type: Number, required: true })
  amount: number;

  @Prop({ type: Number, required: true })
  tax: number;

  @Prop({ type: Number, required: true })
  totalAmount: number;
}

export const HostSubscriptionAsPlanSchema = SchemaFactory.createForClass(HostSubscriptionAsPlan);

@Schema({ timestamps: true })
export class HostSubscriptionAsAddOn extends AbstractAdminDocument {
  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'SubscriptionPlan', required: true })
  subscriptionPlan: SubscriptionPlan;

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'SubscriptionTenure', required: true })
  subscriptionTenure: SubscriptionTenure;

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'SubscriptionPriceRule', required: true })
  subscriptionPriceRule: SubscriptionPriceRule;

  // @Prop({ type: RazorpayAddOnSchema, required: true })
  // razorpayAddOn: RazorpayAddOn;

  @Prop({ type: String, required: false })
  razorpayAddOnId?: string;

  @Prop({ type: Object, required: false })
  razorpayAddOnData?: object;

  @Prop({ type: Date, required: true })
  validFrom: Date;

  @Prop({ type: Date, required: false, default: null })
  validTo: Date | null;

  @Prop({ type: Boolean, required: false, default: false })
  expired: boolean;

  @Prop({ type: Number, required: true })
  amount: number;

  @Prop({ type: Number, required: true })
  tax: number;

  @Prop({ type: Number, required: true })
  totalAmount: number;
}

export const HostSubscriptionAsAddOnSchema = SchemaFactory.createForClass(HostSubscriptionAsAddOn);

@Schema({ timestamps: true })
export class HostChannelManagerAsPlan extends AbstractAdminDocument {
  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'ChannelManagerAsPlan', required: true })
  channelManagerAsPlan: ChannelManagerAsPlan;

  @Prop({ type: Date, required: true })
  validFrom: Date;

  @Prop({ type: Date, required: false, default: null })
  validTo: Date | null;

  @Prop({ type: Boolean, required: false, default: false })
  expired: boolean;

  @Prop({ type: Number, required: true })
  amount: number;

  @Prop({ type: Number, required: true })
  tax: number;

  @Prop({ type: Number, required: true })
  totalAmount: number;
}

export const HostChannelManagerAsPlanSchema =
  SchemaFactory.createForClass(HostChannelManagerAsPlan);

@Schema({ timestamps: true })
export class HostChannelManagerAsAddOn extends AbstractAdminDocument {
  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'ChannelManagerPlan', required: true })
  channelManagerPlan: ChannelManagerPlan;

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'ChannelManagerTenure', required: true })
  channelManagerTenure: ChannelManagerTenure;

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'ChannelManagerPriceRule', required: true })
  channelManagerPriceRule: ChannelManagerPriceRule;

  // @Prop({ type: RazorpayAddOnSchema, required: true })
  // razorpayAddOn: RazorpayAddOn;

  @Prop({ type: String, required: false })
  razorpayAddOnId?: string;

  @Prop({ type: Object, required: false })
  razorpayAddOnData?: object;

  @Prop({ type: Date, required: true })
  validFrom: Date;

  @Prop({ type: Date, required: false, default: null })
  validTo: Date | null;

  @Prop({ type: Boolean, required: false, default: false })
  expired: boolean;

  @Prop({ type: Number, required: true })
  amount: number;

  @Prop({ type: Number, required: true })
  tax: number;

  @Prop({ type: Number, required: true })
  totalAmount: number;
}

export const HostChannelManagerAsAddOnSchema =
  SchemaFactory.createForClass(HostChannelManagerAsAddOn);

@Schema({ timestamps: true })
export class RazorpayUpfrontAddOn extends AbstractAdminDocument {
  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: Number, required: true })
  amount: number;

  @Prop({ type: String, required: true })
  currency: string;
}

export const RazorpayUpfrontAddOnSchema = SchemaFactory.createForClass(RazorpayUpfrontAddOn);

@Schema({ timestamps: true })
export class RazorpayUpfrontAddOnItem extends AbstractAdminDocument {
  @Prop({ type: RazorpayUpfrontAddOnSchema, required: true })
  item: RazorpayUpfrontAddOn;
}

export const RazorpayUpfrontAddOnItemSchema =
  SchemaFactory.createForClass(RazorpayUpfrontAddOnItem);

@Schema({ timestamps: true })
export class RazorpaySubscription extends AbstractAdminDocument {
  @Prop({ type: String })
  plan_id: string;

  @Prop({ type: Number, required: true })
  totalCount: number;

  @Prop({ type: Number, required: true })
  startAt: number;

  @Prop({ type: [RazorpayUpfrontAddOnItemSchema], required: false })
  addons: RazorpayUpfrontAddOnItem[];
}

export const RazorpaySubscriptionSchema = SchemaFactory.createForClass(RazorpaySubscription);

@Schema({ timestamps: true })
export class RazorpayCustomer extends AbstractAdminDocument {
  @Prop({ type: String, required: false })
  customerId?: string;

  @Prop({ type: Object, required: false })
  customerData?: object;
}

@Schema({ timestamps: true })
export class RazorpayTokenAndPayment extends AbstractAdminDocument {
  @Prop({ type: String, required: false })
  tokenId?: string;

  @Prop({ type: Object, required: false })
  tokenData?: object;


  @Prop({ type: Date, required: false })
  expiresAt?: Date;

  @Prop({ type: String, required: false })
  paymentId?: string;

  @Prop({ type: Object, required: false })
  paymentData?: object;

  @Prop({ type: String, required: false })
  paymentStatus?: string;

  @Prop({ type: Date, required: false })
  paymentDate?: Date;

  @Prop({ type: String, required: false })
  billingCycle?: string; // 'promotional_setup' or 'recurring'

  @Prop({ type: Number, required: false })
  amount?: number;


  @Prop({ type: Number, required: false })
  attemptNumber?: number; // Track which attempt this payment was
}

export const RazorpayCustomerSchema = SchemaFactory.createForClass(RazorpayCustomer);
export const RazorpayTokenAndPaymentSchema = SchemaFactory.createForClass(RazorpayTokenAndPayment);

@Schema({ timestamps: true })
export class PropertyUnderSubscription extends AbstractAdminDocument {
  @Prop({ type: mongoose.Schema.Types.ObjectId, required: true })
  propertyId: mongoose.Types.ObjectId;

  @Prop({ type: Date, required: true })
  validFrom: Date;

  @Prop({ type: Date, required: true })
  validTo: Date;
}


@Schema({ timestamps: true })
export class PropertyUnderChannelManagerSubscription extends AbstractAdminDocument {
  @Prop({ type: mongoose.Schema.Types.ObjectId, required: true })
  propertyId: mongoose.Types.ObjectId;

  @Prop({ type: Date, required: true })
  validFrom: Date;

  @Prop({ type: Date, required: true })
  validTo: Date;
}

export const PropertyUnderSubscriptionSchema =
  SchemaFactory.createForClass(PropertyUnderSubscription);

export const PropertyUnderChannelManagerSubscriptionSchema =
  SchemaFactory.createForClass(PropertyUnderChannelManagerSubscription);

@Schema({ timestamps: true })
export class HostPlanSetting extends AbstractAdminDocument {
  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'HostUserDocument', required: false })
  host?: mongoose.Types.ObjectId;

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'HostRequestForm', required: false })
  hostRequestForm?: HostRequestForm;

  @Prop({ type: Date, required: true })
  startDate: Date;

  @Prop({ type: Date, required: true })
  billDate: Date;

  @Prop({ type: Date, required: true })
  dueDate: Date;

  @Prop({ type: Date, required: false })
  expireDate: Date;

  // Trial Period Fields
  @Prop({ type: Boolean, default: false })
  isTrialPeriod: boolean;

  @Prop({ type: Boolean, default: true })
  IsPaidHost?: boolean;

  @Prop({ type: Date, required: false })
  trialStartDate?: Date;

  @Prop({ type: Date, required: false })
  trialEndDate?: Date;

  @Prop({ type: Boolean, default: false })
  trialAutoSubscriptionCreated: boolean;

  @Prop({ type: Date, required: false })
  subscriptionActivatedAt?: Date;

  @Prop({ type: RazorpaySubscriptionSchema, required: false })
  razorpaySubscription?: RazorpaySubscription;

  @Prop({ type: String, unique: false, required: false })
  razorpaySubscriptionId?: string;

  @Prop({ type: Object, required: false })
  razorpaySubscriptionData?: object;

  @Prop({ type: String, required: false })
  razorpaySubscriptionURL?: string;

  @Prop({ type: Boolean, default: true })
  isAutoPayEnabled: boolean;

  @Prop({ type: RazorpayCustomerSchema, required: false })
  razorpayCustomer?: RazorpayCustomer;

  @Prop({ type: [RazorpayTokenAndPaymentSchema], required: false })
  razorpayTokenAndPayments?: RazorpayTokenAndPayment[];

  @Prop({
    type: String,
    enum: Object.values(RazorpaySubscriptionStatus),
    default: RazorpaySubscriptionStatus.CREATED,
  })
  razorpaySubscriptionStatus: string;

  @Prop({ type: [Object], required: false })
  razorpaySubscriptionTimelines: object[];

  @Prop({ type: [HostSubscriptionAsPlanSchema], required: false })
  subscriptionAsPlans: HostSubscriptionAsPlan[];

  @Prop({ type: [HostSubscriptionAsAddOnSchema], required: false })
  subscriptionAsAddOns: HostSubscriptionAsAddOn[];

  @Prop({ type: [HostChannelManagerAsPlanSchema], required: false })
  channelManagerAsPlans: HostChannelManagerAsPlan[];

  @Prop({ type: [HostChannelManagerAsAddOnSchema], required: false })
  channelManagerAsAddOns: HostChannelManagerAsAddOn[];

  @Prop({ type: [PropertyUnderSubscriptionSchema], required: false })
  propertiesUnderSubscription: PropertyUnderSubscription[];

  @Prop({ type: [PropertyUnderChannelManagerSubscriptionSchema], required: false })
  propertiesUnderChannelManagerSubscription: PropertyUnderChannelManagerSubscription[];

  @Prop({ type: String, required: false })
  notes?: string;
}

export const HostPlanSettingSchema = SchemaFactory.createForClass(HostPlanSetting);

export type HostPlanSettingSchemaType = HostPlanSetting & mongoose.Document;

export interface HostPlanSettingModel extends mongoose.Model<HostPlanSetting> {
  getActive(): Promise<HostPlanSetting[]>;
}

HostPlanSettingSchema.statics.getActive = async function (): Promise<HostPlanSetting[]> {
  return this.find({ status: true, deleted: false });
};
