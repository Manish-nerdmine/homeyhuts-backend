import { AbstractAdminDocument } from '@app/common/database';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

class Setting {
  @Prop({ type: String, required: true })
  settingValue: string;

  @Prop({ type: String, required: true })
  settingName: string;
}

class Channel {
  @Prop({ type: [Setting], required: true })
  settings: Setting[];

  @Prop({ type: String, required: true })
  channelCode: string;
}

@Schema({ timestamps: true, versionKey: false })
export class PropertyManagerChannelSettings extends AbstractAdminDocument {
  @Prop({ type: String, required: true, index: true })
  propertyManagerCode: string;

  @Prop({ type: Types.ObjectId, ref: 'NextPaxPropertyManager' })
  propertyManagerId?: string;

  @Prop({ type: [Channel], required: true })
  channels: Channel[];
}

export const PropertyManagerChannelSettingsSchema = SchemaFactory.createForClass(
  PropertyManagerChannelSettings,
);

export type PropertyManagerChannelSettingsDocument = PropertyManagerChannelSettings & Document;

export interface PropertyManagerChannelSettingsModel
  extends Model<PropertyManagerChannelSettingsDocument> {
  getActive(): Promise<PropertyManagerChannelSettingsDocument[]>;
}

PropertyManagerChannelSettingsSchema.statics.getActive = async function (): Promise<
  PropertyManagerChannelSettingsDocument[]
> {
  return this.find({ status: true, deleted: false });
};
