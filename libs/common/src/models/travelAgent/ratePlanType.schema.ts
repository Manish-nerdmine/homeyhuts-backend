import { Model, Document } from 'mongoose';
import { AbstractAdminDocument } from '@app/common/database';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ timestamps: true, versionKey: false })
export class RatePlanType extends AbstractAdminDocument {
  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: String, required: true, unique: true })
  code: string;

  @Prop({ type: String, default: '' })
  description: string;
}

export const RatePlanTypeSchema = SchemaFactory.createForClass(RatePlanType);

export type RatePlanTypeSchemaType = RatePlanType & Document;

export interface TravelAgentTypeModel extends Model<RatePlanType> {
  getActive(): Promise<RatePlanType[]>;
}

RatePlanTypeSchema.statics.getActive = async function (): Promise<RatePlanType[]> {
  return this.find({ status: true, deleted: false });
};
