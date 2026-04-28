import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common';

@Schema({ timestamps: true, versionKey: false })
export class UserPermissionDocument extends AbstractAdminDocument {
  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'UserDocument' })
  user: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'PermissionTypeDocument' }) //Like Dashboard,User
  permissionType: Types.ObjectId;

  @Prop({ type: [SchemaTypes.ObjectId], required: true, ref: 'PermissionDocument' }) //Like Add,Edit,View
  permission: Types.ObjectId[];
}

export const UserPermissionSchema = SchemaFactory.createForClass(UserPermissionDocument);
