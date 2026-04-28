import { SchemaTypes, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

export enum UserStatusType {
  ACTIVATED = 'activated',
  DEACTIVATED = 'deactivated',
}

export type UserStatusHistoryDocumentType = UserStatusHistoryDocument & Document;
@Schema({ versionKey: false })
export class UserStatusHistoryDocument extends AbstractAdminDocument {
  @Prop({ type: String, enum: Object.values(UserStatusType) })
  userStatus: string;

  @Prop({ type: Date, required: true })
  date: Date;

  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'UserDocument' })
  userId: Types.ObjectId;
}

export const UserStatusHistorySchema = SchemaFactory.createForClass(UserStatusHistoryDocument);
