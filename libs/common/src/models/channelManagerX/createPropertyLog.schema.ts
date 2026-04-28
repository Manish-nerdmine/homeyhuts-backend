import { Model, Document, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common/database';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ timestamps: true, versionKey: false })
export class CreatePropertyLog extends AbstractAdminDocument {
  @Prop({ type: String, required: true })
  channexPropertyId: string;

  @Prop({ type: Types.ObjectId, required: true })
  hhPropertyId: Types.ObjectId;

  @Prop({ type: Object, required: true })
  request: Object;

  @Prop({ type: Object, required: true })
  response: Object;
}

export const CreatePropertyLogSchema = SchemaFactory.createForClass(CreatePropertyLog);

export type createPropertyLogDocument = CreatePropertyLog & Document;

export interface CreatePropertyLogModel extends Model<CreatePropertyLog> {
  getActive(): Promise<CreatePropertyLog[]>;
}

CreatePropertyLogSchema.statics.getActive = async function (): Promise<CreatePropertyLog[]> {
  return this.find({ status: true, deleted: false });
};
