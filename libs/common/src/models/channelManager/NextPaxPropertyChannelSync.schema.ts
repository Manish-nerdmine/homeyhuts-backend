import { AbstractAdminDocument } from '@app/common/database';
import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { Document, Model, Types } from 'mongoose';

class PriceDetail {
  @Prop({ type: String, required: true })
  fromDate: string;

  @Prop({ type: String, required: true })
  untilDate: string;

  @Prop({ type: Number, required: true })
  persons: number;

  @Prop({ type: Object, required: true })
  prices: object;
}

class ChannelRateplan {
  @Prop({ type: String, required: true })
  supplierRateplanCode: string;

  @Prop({ type: String, required: true })
  channelRateplanCode: string;
}

const ChannelRateplanSchema = SchemaFactory.createForClass(ChannelRateplan);

@Schema({ _id: false })
class Channel {
  @Prop({ type: String, required: true })
  channelId: string;

  @Prop({ type: String, required: true })
  channelStatus: string;

  @Prop({ type: String, required: true })
  contentStatus: string;

  @Prop({ type: String, required: false })
  channelPropertyId?: string;

  @Prop({ type: String, required: false })
  channelRoomId?: string;

  @Prop({ type: [ChannelRateplanSchema], required: false })
  channelRateplans?: ChannelRateplan[];

  @Prop({ type: [PriceDetail], required: false })
  pricing?: PriceDetail[];
}

const ChannelSchema = SchemaFactory.createForClass(Channel);

@Schema({ timestamps: true, versionKey: false })
export class NextPaxPropertyChannelSync extends AbstractAdminDocument {
  @Prop({ type: String, required: true })
  propertyManagerId: string;

  @Prop({ type: String, required: true })
  nextpaxPropertyId: string;

  @Prop({ type: Types.ObjectId, required: true })
  hhPropertyId: Types.ObjectId;

  @Prop({ type: [ChannelSchema], required: true })
  channels: Channel[];
}

export const NextPaxPropertyChannelSyncSchema = SchemaFactory.createForClass(
  NextPaxPropertyChannelSync,
);

export type NextPaxPropertyChannelSyncSchemaType = NextPaxPropertyChannelSync & Document;

export interface NextPaxPropertyChannelSyncModel extends Model<NextPaxPropertyChannelSync> {
  getActive(): Promise<NextPaxPropertyChannelSync[]>;
}

NextPaxPropertyChannelSyncSchema.statics.getActive = async function (): Promise<
  NextPaxPropertyChannelSync[]
> {
  return this.find({ status: true, deleted: false });
};
