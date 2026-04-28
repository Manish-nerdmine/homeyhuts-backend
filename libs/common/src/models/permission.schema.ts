import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument } from '@app/common';

export enum PermissionCodeType {
  CREATE = 'create',
  READ = 'read',
  UPDATE = 'update',
  DELETE = 'delete',
}

export type PermissionDocumentType = PermissionDocument & Document;

@Schema({ timestamps: true, versionKey: false })
export class PermissionDocument extends AbstractAdminDocument {
  @Prop({ type: String, required: true, maxLength: 100 })
  name: string;

  @Prop({ type: String, enum: Object.values(PermissionCodeType), unique: true, required: true })
  code: PermissionCodeType;

  @Prop({ type: String, maxLength: 255 })
  description: string;
}

export const PermissionSchema = SchemaFactory.createForClass(PermissionDocument);
