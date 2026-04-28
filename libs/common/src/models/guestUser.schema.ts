import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common';

@Schema({ timestamps: true, versionKey: false })
export class GuestUserDocument extends AbstractAdminDocument {
  @Prop({ type: SchemaTypes.ObjectId, unique: true, ref: 'UserDocument' })
  user: Types.ObjectId;

  @Prop({ type: String, unique: true })
  guestReferralCode: string;
}

export const GuestUserSchema = SchemaFactory.createForClass(GuestUserDocument);
