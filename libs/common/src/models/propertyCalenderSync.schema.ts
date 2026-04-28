import { SchemaTypes, Types } from 'mongoose';
import { AbstractDocument } from '@app/common';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ versionKey: false, timestamps: true })
export class PropertyCalenderSyncDocuments extends AbstractDocument {
  @Prop({ type: String, required: true, maxlength: 150 })
  name: string;

  @Prop({ type: String, maxlength: 350, required: false })
  url: string;

  @Prop({ type: SchemaTypes.ObjectId, required: false, ref: 'OTAMasterDocument' })
  ota?: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'PropertyDocument' })
  propertyId: Types.ObjectId;

  @Prop({ type: String, required: false,  maxlength: 150 })
  otaBlockId?: string

  @Prop({ type: Date, default: Date.now})
  lastSync: Date;
}

export const PropertyCalenderSyncSchema = SchemaFactory.createForClass(
  PropertyCalenderSyncDocuments,
);
