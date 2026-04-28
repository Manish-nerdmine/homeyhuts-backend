import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument } from '@app/common';

export type PropertyTypeDocumentType = PropertyTypeDocument & Document;

@Schema({ timestamps: true, versionKey: false })
export class PropertyTypeDocument extends AbstractAdminDocument {
  @Prop({ type: String, required: true, maxLength: 100 })
  name: string;

  @Prop({ type: String, required: true, maxLength: 100 })
  code: string;

  @Prop({ type: String, maxLength: 255 })
  description: string;

  @Prop({ type: String, required: true })
  imageUrl: string;
}

export const PropertyTypeSchema = SchemaFactory.createForClass(PropertyTypeDocument);
