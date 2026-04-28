import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { Types, SchemaTypes } from 'mongoose';
import { AbstractDocument } from '@app/common';

export enum TokenType {
  RESET_PASSWORD = 'reset_password',
  EMAIL_VERIFY = 'email_verify',
  // Add more token types here if needed
}

@Schema({ timestamps: true, versionKey: false })
export class UserTokenDocument extends AbstractDocument {
  @Prop({ type: String })
  token: string;

  @Prop({ type: String, enum: Object.values(TokenType), required: true })
  tokenType: TokenType;

  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'UserDocument' })
  user: Types.ObjectId;
}

export const UserTokenSchema = SchemaFactory.createForClass(UserTokenDocument);

UserTokenSchema.index({ createdAt: 1 }, { expireAfterSeconds: 864000 });
