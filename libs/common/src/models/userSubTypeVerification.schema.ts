import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument } from '@app/common';
import { SchemaTypes, Types } from 'mongoose';

export type UserSubTypeVerificationDocumentType = UserSubTypeVerificationDocument & Document;

@Schema({ versionKey: false })
export class UserSubTypeVerificationDocument extends AbstractAdminDocument {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'CountryDocument' })
  country: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'UserSubTypeDocument' })
  userSubType: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'userVerificationDocument' })
  userVerification: Types.ObjectId;
}

export const UserSubTypeVerificationSchema = SchemaFactory.createForClass(
  UserSubTypeVerificationDocument,
);
