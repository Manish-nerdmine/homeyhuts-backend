import { Model, Document, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common/database';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ timestamps: true, versionKey: false })
export class CreateAvailability extends AbstractAdminDocument {
  @Prop({ type: String, required: true })
  channexPropertyId: string;

  @Prop({ type: Types.ObjectId, required: true })
  hhPropertyId: Types.ObjectId;

  @Prop({ type: Object, required: true })
  request: Object;

  @Prop({ type: Object, required: true })
  response: Object;
}

export const CreateAvailabilitySchema = SchemaFactory.createForClass(CreateAvailability);

export type createAvailabilityDocument = CreateAvailability & Document;

export interface CreateAvailabilityModel extends Model<CreateAvailability> {
  getActive(): Promise<CreateAvailability[]>;
}

CreateAvailabilitySchema.statics.getActive = async function (): Promise<CreateAvailability[]> {
  return this.find({ status: true, deleted: false });
};
