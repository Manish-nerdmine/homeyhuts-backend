import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { AbstractDocument } from '@app/common';

@Schema({ timestamps: true, versionKey: false })
export class CampaignNotificationStatus extends AbstractDocument {
  @Prop({ required: true })
  name: string;

  @Prop({ required: true, unique: true })
  code: string;

  @Prop()
  description?: string;
}

export const CampaignNotificationStatusSchema = SchemaFactory.createForClass(
  CampaignNotificationStatus,
);
