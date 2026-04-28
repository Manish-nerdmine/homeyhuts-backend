import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument } from '@app/common';
import mongoose, { SchemaTypes, Types } from 'mongoose';

export type PropertySettingsDocumentType = PropertySettingsDocument & Document;

@Schema({ timestamps: true, versionKey: false })
export class PropertySettingsDocument extends AbstractAdminDocument {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'PropertyDocument' })
  propertyId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'PropertyMasterSettingsDocument' })
  propertyMasterSettingsId: Types.ObjectId;

  @Prop({
    type: mongoose.Schema.Types.Mixed,
    required: true,
  })
  value: any;
}

export const PropertySettingsSchema = SchemaFactory.createForClass(PropertySettingsDocument);
