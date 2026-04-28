import { SchemaTypes, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

export enum VerificationTypeCode {
  AADHAR = 'aadhar',
}

export type UserVerificationDocumentType = UserVerificationDocument & Document;

@Schema({ versionKey: false })
export class UserVerificationDocument extends AbstractAdminDocument {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'CountryDocument' })
  country: Types.ObjectId;

  @Prop({ type: String, enum: Object.values(VerificationTypeCode), required: true })
  code: string;

  @Prop({ type: String })
  verificationMethod: string;
}

export const UserVerificationSchema = SchemaFactory.createForClass(UserVerificationDocument);
