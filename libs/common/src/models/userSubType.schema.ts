import { SchemaTypes, Types, Model } from 'mongoose';
import { AbstractAdminDocument } from '@app/common';
import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';

export enum UserSubTypeCode {
  SUPER_ADMIN = 'super_admin',
  CUSTOMER_SUPPORT = 'customer_support',
  HHHOST = 'HHHost',
  GUEST = 'guest',
  PROPERTY_OWNER = 'property_owner',
}

export type UserSubTypeDocumentType = UserSubTypeDocument & Document;

@Schema({ _id: false })
class PermissionAccessDocument {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'PermissionTypeDocument' })
  permissionType: Types.ObjectId;

  @Prop({ type: [SchemaTypes.ObjectId], ref: 'PermissionDocument' })
  permissions: Types.ObjectId[];
}

@Schema({ timestamps: true, versionKey: false })
export class UserSubTypeDocument extends AbstractAdminDocument {
  @Prop({ type: String, required: true, maxLength: 100 })
  name: string;

  @Prop({ type: String, enum: Object.values(UserSubTypeCode), required: true })
  code: string;

  @Prop({ type: String, maxLength: 255 })
  description: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'UserTypeDocument' })
  userType: Types.ObjectId;

  @Prop({ type: [PermissionAccessDocument] })
  permissions: PermissionAccessDocument[];
}

export const UserSubTypeSchema = SchemaFactory.createForClass(UserSubTypeDocument);

export interface UserSubTypeModel extends Model<UserSubTypeDocument> {
  getActive(): Promise<UserSubTypeDocument[]>;
}

UserSubTypeSchema.statics.getActive = async function (): Promise<UserSubTypeDocument[]> {
  return this.find({ status: true, deleted: false });
};