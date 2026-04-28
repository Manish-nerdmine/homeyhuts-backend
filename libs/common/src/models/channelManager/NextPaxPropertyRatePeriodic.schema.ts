import { AbstractAdminDocument } from '@app/common/database';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';
import { Document, Model } from 'mongoose';

@Schema({ timestamps: true, versionKey: false })
export class NextPaxPropertyRatePeriodic extends AbstractAdminDocument {
  @Prop({ type: String, required: true })
  propertyManagerId: string;

  @Prop({ type: String, required: true })
  nextPaxPropertyId: string;

  @Prop({ type: SchemaTypes.ObjectId, required: true })
  hhPropertyId: Types.ObjectId;

  @Prop({ type: Object, required: true })
  data: any;
}

export const NextPaxPropertyRatePeriodicSchema = SchemaFactory.createForClass(
  NextPaxPropertyRatePeriodic,
);

export type NextPaxRatePeriodicSchemaType = NextPaxPropertyRatePeriodic & Document;

export interface NextPaxPropertyRatePeriodicModel extends Model<NextPaxPropertyRatePeriodic> {
  getActive(): Promise<NextPaxPropertyRatePeriodic[]>;
}

NextPaxPropertyRatePeriodicSchema.statics.getActive = async function (): Promise<
  NextPaxPropertyRatePeriodic[]
> {
  return this.find({ status: true, deleted: false });
};
