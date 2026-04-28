import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';
import { AbstractDocument } from '@app/common';

export enum MessageType {
  EMAIL = 'email',
  SMS = 'sms',
  WHATSAPP = 'whatsapp',
}

@Schema({ timestamps: true, versionKey: false })
export class MessageTemplate extends AbstractDocument {
  @Prop({ type: String, enum: Object.values(MessageType) })
  type: string;

  @Prop({ type: String, unique: true })
  code: string;

  @Prop({ type: String })
  templateID: string;

  @Prop({ type: String })
  templateString: string;

  @Prop({ type: [String] })
  dataRequired: string[];

  @Prop({ type: Object })
  context: {}
}

@Schema({ _id: false })
export class Messages {
  @Prop({ type: [SchemaTypes.ObjectId], required: true, ref: 'MessageTemplate' })
  email: Types.ObjectId[];

  @Prop({ type: [SchemaTypes.ObjectId], required: true, ref: 'MessageTemplate' })
  sms: Types.ObjectId[];

  @Prop({ type: [SchemaTypes.ObjectId], required: true, ref: 'MessageTemplate' })
  whatsapp: Types.ObjectId[];
}

@Schema({ timestamps: true, versionKey: false })
export class UserActivity extends AbstractDocument {
  @Prop({ type: String })
  name: string;

  @Prop({ type: String, unique: true })
  code: string;

  @Prop({ type: String })
  description: string;

  @Prop({ type: Messages })
  messages: Messages;
}

export const UserActivitySchema = SchemaFactory.createForClass(UserActivity);
export const MessageTemplateSchema = SchemaFactory.createForClass(MessageTemplate);
