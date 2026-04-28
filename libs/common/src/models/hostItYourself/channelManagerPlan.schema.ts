import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument, SubscriptionTenureType } from '@app/common';
import { Document, Model, Types } from 'mongoose';


@Schema({ timestamps: true })
export class ChannelManagerPriceRule extends AbstractAdminDocument {
  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: String, required: true })
  code: string;

  @Prop({ type: Boolean, required: true })
  isDefault: boolean;

  @Prop({ type: String })
  description: string;

  @Prop({ type: Number, required: true })
  quantityFrom: number;

  @Prop({ type: Number, required: true })
  quantityTo: number;

  @Prop({ type: Boolean, required: true })
  perDayIncludesTax: boolean;

  @Prop({ type: Number, required: true })
  perDayGstPercentage: Types.Decimal128;

  @Prop({ type: Number, required: true })
  perDayGstAmount: Types.Decimal128;

  @Prop({ type: Number, required: true })
  perDayAmount: Types.Decimal128;

  @Prop({ type: Number, required: true })
  perDayTotalAmount: Types.Decimal128;

  @Prop({ type: Boolean, required: true })
  includesTax: boolean;

  @Prop({ type: Number, required: true })
  gstPercentage: Types.Decimal128;

  @Prop({ type: Number, required: true })
  gstAmount: Types.Decimal128;

  @Prop({ type: Number, required: true })
  amount: Types.Decimal128;

  @Prop({ type: Number, required: true })
  totalAmount: Types.Decimal128;
}

export const ChannelManagerPriceRuleSchema = SchemaFactory.createForClass(ChannelManagerPriceRule);

@Schema({ timestamps: true })
export class ChannelManagerTenure extends AbstractAdminDocument {
  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: String, required: true })
  code: string;

  @Prop({ type: Boolean, required: true })
  isDefault: boolean;

  @Prop({ type: String, required: true })
  description: string;

  @Prop({ type: Number, required: true })
  quantity: number;

  @Prop({ type: String, enum: Object.values(SubscriptionTenureType), default: SubscriptionTenureType.MONTHLY })
  tensureType: string;
}

export const ChannelManagerTenureSchema = SchemaFactory.createForClass(ChannelManagerTenure);

@Schema({ timestamps: true })
export class ChannelManagerPlan extends AbstractAdminDocument {
  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: String, unique: true, required: true })
  code: string;

  @Prop({ type: Boolean, required: false, default: false })
  isDefault: boolean;

  @Prop({ type: String, required: false })
  description: string;

  @Prop([ChannelManagerTenureSchema])
  tenures: ChannelManagerTenure[];

  @Prop([ChannelManagerPriceRuleSchema])
  priceRules: ChannelManagerPriceRule[];
}

export const ChannelManagerPlanSchema = SchemaFactory.createForClass(ChannelManagerPlan);

export type ChannelManagerPlanSchemaType = ChannelManagerPlan & Document;

export interface ChannelManagerPlanModel extends Model<ChannelManagerPlan> {
  getActive(): Promise<ChannelManagerPlan[]>;
}

ChannelManagerPlanSchema.statics.getActive = async function (): Promise<ChannelManagerPlan[]> {
  return this.find({ status: true, deleted: false });
};

ChannelManagerPlanSchema.statics.getDefault = async function (): Promise<ChannelManagerPlan> {
  return this.findOne({ status: true, deleted: false, isDefault: true });
};

ChannelManagerPlanSchema.statics.getActiveTensures = async function (): Promise<ChannelManagerTenure[]> {
  return this.find({ "tensures.status": true, "tensures.deleted": false });
};

ChannelManagerPlanSchema.statics.getDefaultTensure = async function (): Promise<ChannelManagerTenure> {
  return this.findOne({ "tensures.status": true, "tensures.deleted": false, "tensures.isDefault": true });
};

ChannelManagerPlanSchema.statics.getActivePriceRules = async function (): Promise<ChannelManagerPriceRule[]> {
  return this.find({ "priceRules.status": true, "priceRules.deleted": false });
};

ChannelManagerPlanSchema.statics.getDefaultPriceRule = async function (): Promise<ChannelManagerPriceRule> {
  return this.findOne({ "priceRules.status": true, "priceRules.deleted": false, "priceRules.isDefault": true });
};
