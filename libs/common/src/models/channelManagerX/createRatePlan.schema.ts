import { Model, Document, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common/database';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ timestamps: true, versionKey: false })
export class CreateRatePlanLog extends AbstractAdminDocument {
  @Prop({ type: String, required: true })
  channexPropertyId: string;

  @Prop({ type: Types.ObjectId, required: false })
  hhPropertyId?: Types.ObjectId;

  @Prop({ type: Object, required: true })
  request: Object;

  @Prop({ type: Object, required: true })
  response: Object;
}

export const CreateRatePlanLogSchema = SchemaFactory.createForClass(CreateRatePlanLog);

export type createRatePlanLogDocument = CreateRatePlanLog & Document;

export interface CreateRatePlanLogModel extends Model<CreateRatePlanLog> {
  getActive(): Promise<CreateRatePlanLog[]>;
}

CreateRatePlanLogSchema.statics.getActive = async function (): Promise<CreateRatePlanLog[]> {
  return this.find({ status: true, deleted: false });
};
