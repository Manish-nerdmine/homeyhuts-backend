import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import * as mongoose from 'mongoose';
import { AbstractDocument } from '@app/common';

@Schema({ timestamps: true, versionKey: false })
export class CampaignEntry extends AbstractDocument {
  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'Campaign', required: true })
  campaign_id: string;

  @Prop({ required: true, type: Object })
  data: object;

  @Prop({ required: true, type: Object })
  signature_data: object;
}

export const CampaignEntrySchema = SchemaFactory.createForClass(CampaignEntry);
