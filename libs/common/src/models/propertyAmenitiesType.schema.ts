import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument } from '@app/common';

export type PropertyAmenitiesTypeDocumentType = PropertyAmenitiesTypeDocument & Document;

@Schema({ timestamps: true, versionKey: false })
export class PropertyAmenitiesTypeDocument extends AbstractAdminDocument {
  @Prop({ type: String, required: true, maxLength: 100 })
  name: string;

  @Prop({ type: String, required: true, unique: true, maxLength: 100 })
  code: string;

  @Prop({ type: Array, required: true })
  show: string;
}

export const PropertyAmenitiesTypeSchema = SchemaFactory.createForClass(
  PropertyAmenitiesTypeDocument,
);
