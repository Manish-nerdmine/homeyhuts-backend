import { SchemaTypes, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common';
import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';

@Schema({ timestamps: true, versionKey: false })
export class UserDocVerificationDocument extends AbstractAdminDocument {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'UserVerificationDocument', required: true })
  userVerification: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'UserDocument' })
  user: Types.ObjectId;

  @Prop({ type: Object, required: true })
  dataCollected: object; // Object
}

export const UserDocVerificationSchema = SchemaFactory.createForClass(UserDocVerificationDocument);
