import { Model, Document, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common/database';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ timestamps: true, versionKey: false })
export class ChannelPropertySync extends AbstractAdminDocument {
  @Prop({ type: String, required: true })
  channexPropertyId: string;

  @Prop({ type: String, required: true })
  roomTypeId: string;

  @Prop({ type: Types.ObjectId, required: true })
  hhPropertyId: Types.ObjectId;

  @Prop({ type: Number, unique: false })
  hhpropertySerialId?: number;
}

export const ChannelPropertySyncSchema = SchemaFactory.createForClass(ChannelPropertySync);

export type ChannelPropertySyncDocument = ChannelPropertySync & Document;

export interface ChannelPropertySyncModel extends Model<ChannelPropertySync> {
  getActive(): Promise<ChannelPropertySync[]>;
}

ChannelPropertySyncSchema.statics.getActive = async function (): Promise<ChannelPropertySync[]> {
  return this.find({ status: true, deleted: false });
};
