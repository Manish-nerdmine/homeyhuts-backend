import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument } from '@app/common';

@Schema({ timestamps: true, versionKey: false })
export class CampaignEntryNotificationStatusTimeline extends AbstractAdminDocument {
  @Prop()
  current_status: string;
}

export const CampaignEntryNotificationStatusTimelineSchema = SchemaFactory.createForClass(
  CampaignEntryNotificationStatusTimeline,
);
