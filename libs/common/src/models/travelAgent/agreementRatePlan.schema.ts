import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { AbstractDocument } from '@app/common';
import { Document, Model, Types } from 'mongoose';

@Schema({ versionKey: false })
export class AgreementRatePlan extends AbstractDocument {
  @Prop({ type: Types.ObjectId, ref: 'TravelAgent', required: false, index: true })
  agentId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'RatePlan', required: true, index: true })
  defaultRatePlan: Types.ObjectId;

  @Prop([
    {
      from: { type: Date, required: true },
      to: { type: Date, required: true },
      ratePlan: { type: Types.ObjectId, ref: 'RatePlan', required: true },
    },
  ])
  ratePlanApplies: Array<{
    from: Date;
    to: Date;
    ratePlan: Types.ObjectId;
  }>;
}

export const AgreementRatePlanSchema = SchemaFactory.createForClass(AgreementRatePlan);

export type AgreementRatePlanSchemaType = AgreementRatePlan & Document;

export interface AgreementRatePlanModel extends Model<AgreementRatePlan> {
  getActive(): Promise<AgreementRatePlan[]>;
}

AgreementRatePlanSchema.statics.getActive = async function (): Promise<AgreementRatePlan[]> {
  return this.find({ status: true, deleted: false });
};

