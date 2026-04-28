import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { AbstractDocument } from '@app/common';

export type PermissionTypeDocumentType = PermissionTypeDocument & Document;

@Schema({ timestamps: true, versionKey: false })
export class PermissionTypeDocument extends AbstractDocument {
  @Prop({ type: String, required: true, maxLength: 100 })
  name: string;

  @Prop({ type: String, required: true, unique: true })
  code: string;

  @Prop({ type: String, maxLength: 255 })
  description: string;
}

export const PermissionTypeSchema = SchemaFactory.createForClass(PermissionTypeDocument);
