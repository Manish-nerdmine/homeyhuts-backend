import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';
import { AbstractDocument } from '@app/common';

@Schema({ timestamps: true, versionKey: false })
export class HostReferedUserDocument extends AbstractDocument {
  @Prop({ type: SchemaTypes.ObjectId, unique: true, ref: 'UserDocument' })
  user: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, unique: true, ref: 'HostUserDocument' })
  referredUser: Types.ObjectId;
}

export const HostReferedUserchema = SchemaFactory.createForClass(HostReferedUserDocument);
