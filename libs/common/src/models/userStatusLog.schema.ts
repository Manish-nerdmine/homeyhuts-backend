import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { AbstractDocument } from '@app/common';
import { SchemaTypes, Types } from 'mongoose';

export type UserStatusLogType = UserStatusLogDocument & Document;

export enum UserStatusType {
  ACTIVATE = 'activate',
  DEACTIVATE = 'deactivate',
}

@Schema({ versionKey: false, timestamps: true })
export class UserStatusLogDocument extends AbstractDocument {
  @Prop({ type: SchemaTypes.ObjectId, unique: true, ref: 'UserDocument' })
  userId: Types.ObjectId;

  @Prop({ type: String, enum: Object.values(UserStatusType) })
  UserStatusType: string;

  @Prop({ type: String, required: true, maxLength: 100 })
  reason: string;
}

export const UserStatusLogSchema = SchemaFactory.createForClass(UserStatusLogDocument);
