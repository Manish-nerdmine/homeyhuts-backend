import { AbstractAdminDocument } from '@app/common';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Model, SchemaTypes, Types } from 'mongoose';

@Schema({ timestamps: true, versionKey: false })
export class RatePlan extends AbstractAdminDocument {
  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: String, required: true, unique: true, index: true })
  code: string;

  @Prop({ type: String })
  description: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'RatePlanType', required: true })
  ratePlanType: Types.ObjectId;

  @Prop({ type: Boolean, required: true, default: true })
  percentageOrValue: boolean;

  @Prop({ type: SchemaTypes.Decimal128, required: true })
  value: Types.Decimal128;

  @Prop({ type: Boolean, required: true, default: false })
  propertyOrWhole: boolean;

  @Prop([{ type: SchemaTypes.ObjectId, ref: 'PropertyDocument', required: false }])
  properties?: Types.ObjectId;
}

export const RatePlanSchema = SchemaFactory.createForClass(RatePlan);

export type RatePlanSchemaType = RatePlan & Document;

export interface RatePlanModel extends Model<RatePlan> {
  getActive(): Promise<RatePlan[]>;
}

RatePlanSchema.statics.getActive = async function (): Promise<RatePlan[]> {
  return this.find({ status: true, deleted: false });
};
