import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument, AbstractDocument } from '@app/common';
import { SchemaTypes, Types } from 'mongoose';

export enum QueryStatus {
  UNASSIGNED = 'unassigned',
  OPEN = 'open',
  CLOSED = 'closed',
}

export enum QueryFrom {
  ARYA = 'arya',
}

@Schema({ timestamps: true, versionKey: false })
export class UserQueries extends AbstractDocument {
  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'PropertyDocument' })
  propertyId: Types.ObjectId;

  @Prop({ type: String, required: true })
  query: string;

  @Prop({ type: String, required: false })
  answer?: string;

  @Prop({ type: String, enum: Object.values(QueryStatus), default: QueryStatus.UNASSIGNED })
  queryStatus: string;

  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'UserDocument' })
  assignedTo: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'UserDocument', required: false })
  resolvedBy?: Types.ObjectId;

  @Prop({ type: String, enum: Object.values(QueryFrom), default: QueryFrom.ARYA })
  queryFrom: string;
}

@Schema({ timestamps: true, versionKey: false })
export class ChatBotUserQueriesDocument extends AbstractAdminDocument {
  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'UserDocument' })
  user: Types.ObjectId;

  @Prop({ type: Array })
  userQueries: UserQueries[];
}

export const ChatBotUserQueriesSchema = SchemaFactory.createForClass(ChatBotUserQueriesDocument);
