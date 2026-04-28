import { AbstractAdminDocument } from '@app/common/database';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { Document, Model } from 'mongoose';

// Sub-schema for Restrictions
class Restrictions {
  @Prop({ type: Number, required: true })
  minStay: number;

  @Prop({ type: Number, required: true })
  maxStay: number;

  @Prop({ type: Boolean, required: true })
  departuresAllowed: boolean;

  @Prop({ type: Boolean, required: true })
  arrivalsAllowed: boolean;
}

// Sub-schema for Data Item
class DataItem {
  @Prop({ type: Date, required: true })
  fromDate: Date;

  @Prop({ type: Date, required: true })
  untilDate: Date;

  @Prop({ type: Number, required: true })
  quantity: number;

  @Prop({ type: Restrictions })
  restrictions?: Restrictions;
}

@Schema({ timestamps: true, versionKey: false })
export class NextPaxPropertyAvailability extends AbstractAdminDocument {
  @Prop({ type: String, required: true })
  propertyManagerId: string;

  @Prop({ type: String, required: true })
  nextPaxPropertyId: string;

  @Prop({ type: Types.ObjectId, required: true })
  hhPropertyId: Types.ObjectId;

  @Prop({ type: [DataItem], required: true })
  data: DataItem[];
}

export const NextPaxPropertyAvaialabilitySchema = SchemaFactory.createForClass(
  NextPaxPropertyAvailability,
);

export type NextPaxDataCollectionSchemaType = NextPaxPropertyAvailability & Document;

export interface NextPaxPropertyAvailabilityModel extends Model<NextPaxPropertyAvailability> {
  getActive(): Promise<NextPaxPropertyAvailability[]>;
}

NextPaxPropertyAvaialabilitySchema.statics.getActive = async function (): Promise<
  NextPaxPropertyAvailability[]
> {
  return this.find({ status: true, deleted: false });
};
