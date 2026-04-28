import { Model, Document, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common/database';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ timestamps: true, versionKey: false })
export class ChannexBookingLogs extends AbstractAdminDocument {
  @Prop({ type: String, required: true })
  channexPropertyId: string;

  @Prop({ type: Types.ObjectId, required: false })
  hhPropertyId?: Types.ObjectId;

  @Prop({ type: Object, required: true })
  request: Object;

  @Prop({ type: Object, required: true })
  response: Object;

  @Prop({ type: String, required: false })
  roomTypeId?: string;

  @Prop({ type: String, required: false })
  ratePlanId?: string;
}

export const CreateChannexBookingLogsSchema = SchemaFactory.createForClass(ChannexBookingLogs);

export type ChannexBookingLogsDocuments = ChannexBookingLogs & Document;

export interface ChannexBookingLogsModel extends Model<ChannexBookingLogs> {
  getActive(): Promise<ChannexBookingLogs[]>;
}

CreateChannexBookingLogsSchema.statics.getActive = async function (): Promise<
  ChannexBookingLogs[]
> {
  return this.find({ status: true, deleted: false });
};
