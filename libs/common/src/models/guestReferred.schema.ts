import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';
import { AbstractDocument } from '@app/common';

@Schema({ timestamps: true, versionKey: false })
export class GuestReferedUserDocument extends AbstractDocument {
  @Prop({ type: SchemaTypes.ObjectId, unique: true, ref: 'UserDocument' })
  user: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, unique: true, ref: 'GuestUserDocument' })
  referredUser: Types.ObjectId;
}

export const GuestReferredUserSchema = SchemaFactory.createForClass(GuestReferedUserDocument);
