import { Model, Document, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common/database';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ timestamps: true, versionKey: false })
export class ChannelFullSyncLogs extends AbstractAdminDocument {
  @Prop({ type: String, required: false })
  channexPropertyId: string;

  @Prop({ type: Types.ObjectId, required: false })
  hhPropertyId?: Types.ObjectId;

  @Prop({ type: String, required: true })
  channelId: string;

  @Prop({ type: String, required: true, enum: ['FULL_SYNC', 'PARTIAL_SYNC', 'AVAILABILITY_SYNC', 'PRICING_SYNC'] })
  syncType: string;

  @Prop({ type: String, required: true })
  channelName: string;

  @Prop({ type: Object, required: false })
  request: Object;

  @Prop({ type: Object, required: false })
  response: Object;
}

export const ChannelFullSyncLogsSchema = SchemaFactory.createForClass(ChannelFullSyncLogs);

export type ChannelFullSyncLogsDocument = ChannelFullSyncLogs & Document;

export interface ChannelFullSyncLogsModel extends Model<ChannelFullSyncLogs> {
  getActive(): Promise<ChannelFullSyncLogs[]>;
  getByPropertyId(propertyId: string): Promise<ChannelFullSyncLogs[]>;
  getLatestSync(propertyId: string): Promise<ChannelFullSyncLogs>;
}

ChannelFullSyncLogsSchema.statics.getActive = async function (): Promise<ChannelFullSyncLogs[]> {
  return this.find({ status: true, deleted: false });
};

ChannelFullSyncLogsSchema.statics.getByPropertyId = async function (propertyId: string): Promise<ChannelFullSyncLogs[]> {
  return this.find({ hhPropertyId: propertyId, deleted: false }).sort({ createdAt: -1 });
};

ChannelFullSyncLogsSchema.statics.getLatestSync = async function (propertyId: string): Promise<ChannelFullSyncLogs> {
  return this.findOne({ hhPropertyId: propertyId, deleted: false }).sort({ createdAt: -1 });
};
