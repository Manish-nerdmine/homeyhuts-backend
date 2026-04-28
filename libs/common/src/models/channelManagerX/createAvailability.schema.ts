import { Model, Document, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common/database';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

class AvailabilityValue {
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
export class propertyAvailability extends AbstractAdminDocument {
  @Prop({ type: String, required: true })
  channexPropertyId: string;

  @Prop({ type: [AvailabilityValue], required: true })
  values: AvailabilityValue[];
}

export const PropertyAvailabilitySchema = SchemaFactory.createForClass(propertyAvailability);

export type propertyAvailabilityDocument = propertyAvailability & Document;

export interface PropertyAvailabilityModel extends Model<propertyAvailability> {
  getActive(): Promise<propertyAvailability[]>;
}

PropertyAvailabilitySchema.statics.getActive = async function (): Promise<propertyAvailability[]> {
  return this.find({ status: true, deleted: false });
};
