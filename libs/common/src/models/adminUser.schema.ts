import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common';

@Schema({ timestamps: true, versionKey: false })
export class AdminUserDocument extends AbstractAdminDocument {
  @Prop({ type: String, maxLength: 100 })
  employeeId: string;

  @Prop({ type: SchemaTypes.ObjectId, unique: true, ref: 'UserDocument' })
  user: Types.ObjectId;
}

export const AdminUserSchema = SchemaFactory.createForClass(AdminUserDocument);
