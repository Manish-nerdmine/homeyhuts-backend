import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument, SubscriptionTenureType } from '@app/common';
import { Document, Model, Types } from 'mongoose';


@Schema({ timestamps: true })
export class SubscriptionPriceRule extends AbstractAdminDocument {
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

export const SubscriptionPriceRuleSchema = SchemaFactory.createForClass(SubscriptionPriceRule);

@Schema({ timestamps: true })
export class SubscriptionTenure extends AbstractAdminDocument {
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

export const SubscriptionTenureSchema = SchemaFactory.createForClass(SubscriptionTenure);

@Schema({ timestamps: true })
export class SubscriptionPlan extends AbstractAdminDocument {
  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: String, unique: true, required: true })
  code: string;

  @Prop({ type: Boolean, required: false, default: false })
  isDefault: boolean;

  @Prop({ type: String, required: false })
  description: string;

  @Prop([SubscriptionTenureSchema])
  tenures: SubscriptionTenure[];

  @Prop([SubscriptionPriceRuleSchema])
  priceRules: SubscriptionPriceRule[];
}

export const SubscriptionPlanSchema = SchemaFactory.createForClass(SubscriptionPlan);

export type SubscriptionPlanSchemaType = SubscriptionPlan & Document;

export interface SubscriptionPlanModel extends Model<SubscriptionPlan> {
  getActive(): Promise<SubscriptionPlan[]>;
}

SubscriptionPlanSchema.statics.getActive = async function (): Promise<SubscriptionPlan[]> {
  return this.find({ status: true, deleted: false });
};

SubscriptionPlanSchema.statics.getDefault = async function (): Promise<SubscriptionPlan> {
  return this.findOne({ status: true, deleted: false, isDefault: true });
};

SubscriptionPlanSchema.statics.getActiveTensures = async function (): Promise<SubscriptionTenure[]> {
  return this.find({ "tensures.status": true, "tensures.deleted": false });
};

SubscriptionPlanSchema.statics.getDefaultTensure = async function (): Promise<SubscriptionTenure> {
  return this.findOne({ "tensures.status": true, "tensures.deleted": false, "tensures.isDefault": true });
};

SubscriptionPlanSchema.statics.getActivePriceRules = async function (): Promise<SubscriptionPriceRule[]> {
  return this.find({ "priceRules.status": true, "priceRules.deleted": false });
};

SubscriptionPlanSchema.statics.getDefaultPriceRule = async function (): Promise<SubscriptionPriceRule> {
  return this.findOne({ "priceRules.status": true, "priceRules.deleted": false, "priceRules.isDefault": true });
};
