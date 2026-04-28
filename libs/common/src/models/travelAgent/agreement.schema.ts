import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument } from '@app/common';
import { Document, Model, Types } from 'mongoose';
import { RatePlan } from './ratePlan.schema';

@Schema({ timestamps: true })
class RatePlanEmbedded {
  @Prop({ type: Types.ObjectId, ref: 'RatePlan', required: true })
  ratePlan: RatePlan;

  @Prop({ type: Boolean, default: false })
  default: boolean;
}

@Schema({ timestamps: true })
export class Agreement extends AbstractAdminDocument {
  @Prop({ required: true })
  name: string;

  @Prop({ required: true })
  docURL: string;

  @Prop({ type: [RatePlanEmbedded] })
  ratePlans: RatePlanEmbedded[];

  @Prop({ type: Types.ObjectId, ref: 'TravelAgent', required: true, index: true })
  agentId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'AgreementType', required: true, index: true })
  agreementsType: Types.ObjectId;

  @Prop({ required: true })
  expiry: Date;
}

export const AgreementSchema = SchemaFactory.createForClass(Agreement);

export type AgreementSchemaType = Agreement & Document;

export interface AgreementModel extends Model<Agreement> {
  getActive(): Promise<Agreement[]>;
}

AgreementSchema.statics.getActive = async function (): Promise<Agreement[]> {
  return this.find({ status: true, deleted: false });
};

// Static method to update expired agreements
AgreementSchema.statics.updateExpiredAgreements = async function (): Promise<void> {
  const currentDate = new Date();
  await this.updateMany(
    { expiry: { $lt: currentDate }, status: true },
    { $set: { status: false } }
  );
};
