import { Model, Document, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common/database';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

class PricingValue {
  @Prop({ type: Types.UUID, required: true })
  propertyId: string;

  @Prop({ type: Types.UUID, required: false })
  roomTypeId?: string;

  @Prop({ type: Date, required: true })
  fromDate: Date;

  @Prop({ type: Date, required: true })
  toDate: Date;

  @Prop({ type: Number, required: true })
  availability: number;
}

@Schema({ timestamps: true, versionKey: false })
export class propertyPricing extends AbstractAdminDocument {
  @Prop({ type: String, required: true })
  channexPropertyId: string;

  @Prop({ type: [PricingValue], required: true })
  values: PricingValue[];
}

export const PropertyPricingSchema = SchemaFactory.createForClass(propertyPricing);

export type propertyPricingDocument = propertyPricing & Document;

export interface PropertyPricingModel extends Model<propertyPricing> {
  getActive(): Promise<propertyPricing[]>;
}

PropertyPricingSchema.statics.getActive = async function (): Promise<propertyPricing[]> {
  return this.find({ status: true, deleted: false });
};
