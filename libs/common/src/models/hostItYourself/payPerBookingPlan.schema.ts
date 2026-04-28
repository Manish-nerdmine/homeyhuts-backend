import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument, SubscriptionTenureType } from '@app/common';
import { Document, Model, Types } from 'mongoose';

@Schema({ timestamps: true })
export class PayPerBookingPriceRule extends AbstractAdminDocument {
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

  @Prop({ type: Boolean })
  isPercentage: boolean;

  @Prop({ type: Types.Decimal128 })
  value: number;

  @Prop({ type: Boolean })
  includesTax: boolean;

  @Prop({ type: Number })
  gstPercentage: Types.Decimal128;

  @Prop({ type: Number })
  gstAmount: Types.Decimal128;

  @Prop({ type: Number })
  amount: Types.Decimal128;

  @Prop({ type: Number })
  totalAmount: Types.Decimal128;
}

export const PayPerBookingPriceRuleSchema = SchemaFactory.createForClass(PayPerBookingPriceRule);

@Schema({ timestamps: true })
export class PayPerBookingTenure extends AbstractAdminDocument {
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

  @Prop({
    type: String,
    enum: Object.values(SubscriptionTenureType),
    default: SubscriptionTenureType.MONTHLY,
  })
  tensureType: string;
}

export const PayPerBookingTenureSchema = SchemaFactory.createForClass(PayPerBookingTenure);

@Schema({ timestamps: true })
export class PayPerBookingPlan extends AbstractAdminDocument {
  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: String, unique: true, required: true })
  code: string;

  @Prop({ type: Boolean, required: false, default: false })
  isDefault: boolean;

  @Prop({ type: String, required: false })
  description: string;

  @Prop([PayPerBookingTenureSchema])
  tenures: PayPerBookingTenure[];

  @Prop([PayPerBookingPriceRuleSchema])
  priceRules: PayPerBookingPriceRule[];
}

export const PayPerBookingPlanSchema = SchemaFactory.createForClass(PayPerBookingPlan);

export type PayPerBookingPlanSchemaType = PayPerBookingPlan & Document;

export interface PayPerBookingPlanModel extends Model<PayPerBookingPlan> {
  getActive(): Promise<PayPerBookingPlan[]>;
}

PayPerBookingPlanSchema.statics.getActive = async function (): Promise<PayPerBookingPlan[]> {
  return this.find({ status: true, deleted: false });
};

PayPerBookingPlanSchema.statics.getDefault = async function (): Promise<PayPerBookingPlan> {
  return this.findOne({ status: true, deleted: false, isDefault: true });
};

PayPerBookingPlanSchema.statics.getActiveTensures = async function (): Promise<
  PayPerBookingTenure[]
> {
  return this.find({ 'tensures.status': true, 'tensures.deleted': false });
};

PayPerBookingPlanSchema.statics.getDefaultTensure =
  async function (): Promise<PayPerBookingTenure> {
    return this.findOne({
      'tensures.status': true,
      'tensures.deleted': false,
      'tensures.isDefault': true,
    });
  };

PayPerBookingPlanSchema.statics.getActivePriceRules = async function (): Promise<
  PayPerBookingPriceRule[]
> {
  return this.find({ 'priceRules.status': true, 'priceRules.deleted': false });
};

PayPerBookingPlanSchema.statics.getDefaultPriceRule =
  async function (): Promise<PayPerBookingPriceRule> {
    return this.findOne({
      'priceRules.status': true,
      'priceRules.deleted': false,
      'priceRules.isDefault': true,
    });
  };
