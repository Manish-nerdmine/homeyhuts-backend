import { Model, Document, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common/database';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ timestamps: true, versionKey: false })
export class CreateRoomTypeLog extends AbstractAdminDocument {
  @Prop({ type: String, required: true })
  channexPropertyId: string;

  @Prop({ type: Types.ObjectId, required: true })
  hhPropertyId: Types.ObjectId;

  @Prop({ type: Object, required: true })
  request: Object;

  @Prop({ type: Object, required: true })
  response: Object;
}

export const CreateRoomTypeLogSchema = SchemaFactory.createForClass(CreateRoomTypeLog);

export type createRoomTypeLogDocument = CreateRoomTypeLog & Document;

export interface CreateRoomTypeLogModel extends Model<CreateRoomTypeLog> {
  getActive(): Promise<CreateRoomTypeLog[]>;
}

CreateRoomTypeLogSchema.statics.getActive = async function (): Promise<CreateRoomTypeLog[]> {
  return this.find({ status: true, deleted: false });
};
