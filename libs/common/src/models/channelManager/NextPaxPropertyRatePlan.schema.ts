import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Document, SchemaTypes, Types } from 'mongoose';

class Restriction {
  @Prop({ type: Date, required: true })
  fromDate: Date;

  @Prop({ type: Date, required: true })
  untilDate: Date;

  @Prop({ type: Number })
  maximumStay: number;

  @Prop({ type: Number })
  minimumStay: number;

  @Prop({ type: Boolean })
  arrivalsAllowed: boolean;

  @Prop({ type: Boolean })
  departuresAllowed: boolean;

  @Prop({ type: Number })
  maxDaysBeforeArrival: number;

  @Prop({ type: Number })
  minDaysBeforeArrival: number;

  @Prop({ type: Number })
  maximumStayThrough: number;

  @Prop({ type: Number })
  minimumStayThrough: number;

  @Prop({ type: String })
  availabilityStatus: string;
}

// Sub-schema for Rateplan
class Rateplan {
  @Prop({ type: Boolean, required: true })
  taxIncluded: boolean;

  @Prop({ type: String, required: true })
  supplierRateplanCode: string;

  @Prop({ type: String })
  supplierRateplanName: string;

  @Prop({ type: Date })
  validFromDate: Date;

  @Prop({ type: Date })
  validUntilDate: Date;

  @Prop({ type: Date })
  arrivalsFromDate: Date;

  @Prop({ type: Date })
  arrivalsUntilDate: Date;

  @Prop({ type: Number })
  pricingOffset: number;

  @Prop({ type: String })
  pricingType: string;

  @Prop({ type: String })
  mealPlan: string;

  @Prop({ type: Number })
  minimumLengthOfStay: number;

  @Prop({ type: Number })
  maxDaysBeforeArrival: number;

  @Prop({ type: Number })
  minDaysBeforeArrival: number;

  @Prop({ type: String })
  channelPolicyId: string;

  @Prop({ type: Number })
  policyId: number;

  @Prop({ type: [String] })
  applicableChannels: string[];

  @Prop({ type: [Restriction], required: true })
  restrictions: Restriction[];
}

// Main Schema for PropertyRatePlan
@Schema({ timestamps: true, versionKey: false })
export class PropertyRatePlan extends Document {
  @Prop({ type: Types.ObjectId, required: true })
  HHPropertyId: Types.ObjectId;

  @Prop({ type: String, required: true })
  NextPaxPropertyId: string;

  // @Prop({ type: SchemaTypes.ObjectId, ref: 'NextPaxPropertyMapping', required: true })
  // propertyManagerId: Types.ObjectId;

  @Prop({ type: [Rateplan], required: true })
  rateplans: Rateplan[];
}

export const PropertyRatePlanSchema = SchemaFactory.createForClass(PropertyRatePlan);

export type NextPaxPropertyRatePlanSchemaType = PropertyRatePlan & Document;

export interface NextPaxPropertyRatePlanModel extends Model<PropertyRatePlan> {
  getActive(): Promise<PropertyRatePlan[]>;
}

PropertyRatePlanSchema.statics.getActive = async function (): Promise<PropertyRatePlan[]> {
  return this.find({ status: true, deleted: false });
};
