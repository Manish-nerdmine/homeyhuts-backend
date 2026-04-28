import { Model, Document, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common/database';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ timestamps: true, versionKey: false })
export class CreatePricing extends AbstractAdminDocument {
  @Prop({ type: String, required: true })
  channexPropertyId: string;

  @Prop({ type: Types.ObjectId, required: true })
  hhPropertyId: Types.ObjectId;

  @Prop({ type: Object, required: true })
  request: Object;

  @Prop({ type: Object, required: true })
  response: Object;
}

export const CreatePricingSchema = SchemaFactory.createForClass(CreatePricing);

export type createPricingDocument = CreatePricing & Document;

export interface ChannelPricingModel extends Model<CreatePricing> {
  getActive(): Promise<CreatePricing[]>;
}

CreatePricingSchema.statics.getActive = async function (): Promise<CreatePricing[]> {
  return this.find({ status: true, deleted: false });
};
