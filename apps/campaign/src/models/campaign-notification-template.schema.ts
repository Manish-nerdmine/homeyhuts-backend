import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import * as mongoose from 'mongoose';
import { AbstractDocument } from '@app/common';

@Schema({ timestamps: true, versionKey: false })
export class CampaignNotificationTemplate extends AbstractDocument {
  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'CampaignNotificationType', required: true })
  campaign_notification_type: string;

  @Prop({ required: true })
  name: string;

  @Prop({ required: true, unique: true })
  code: string;

  @Prop()
  description?: string;

  @Prop({ required: true })
  template: string;
}

export const CampaignNotificationTemplateSchema = SchemaFactory.createForClass(
  CampaignNotificationTemplate,
);
