import { SchemaTypes, Types } from 'mongoose';
import { AbstractDocument } from '@app/common';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

export type userFilesDocumentType = UserFilesDocument & Document;

export enum UserFileType {
  BOOKING = 'booking',
  VERIFICATION = 'verification', // Add more type here if needed
  PROFILE = 'profile',
}

@Schema({ versionKey: false, timestamps: true })
export class UserFilesDocument extends AbstractDocument {
  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: String, enum: Object.values(UserFileType), required: true })
  type: string;

  @Prop({ type: String, required: true })
  fileUrl: string;

  @Prop({ type: String, required: true })
  extension?: string;

  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'UserDocument' })
  user: Types.ObjectId;
}

export const UserFilesSchema = SchemaFactory.createForClass(UserFilesDocument);
