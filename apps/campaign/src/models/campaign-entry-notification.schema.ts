import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import * as mongoose from 'mongoose';
import { AbstractAdminDocument } from '@app/common';

@Schema({ timestamps: true, versionKey: false })
export class CampaignEntryNotification extends AbstractAdminDocument {
  @Prop({
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CampaignEntryNotificationStatusTimeline',
    required: true,
  })
  campaign_entry: string;

  @Prop({ required: true })
  campaign_notification: string;

  @Prop({ required: true })
  rendered_template: string;

  @Prop({ required: true })
  current_status: string;

  @Prop()
  status_timeline: Array<any>;
}

export const CampaignEntryNotificationSchema =
  SchemaFactory.createForClass(CampaignEntryNotification);
