import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { AbstractDocument } from '@app/common';
import { SchemaTypes, Types } from 'mongoose';

@Schema({ timestamps: true, versionKey: false })
export class CancellationOtpDocument extends AbstractDocument {
  @Prop({ type: String, required: true, maxLength: 15 })
  phone: string;

  @Prop({ type: String })
  otp: string;

  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'UserDocument' })
  userId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'BookingDocument' })
  bookingId: Types.ObjectId;
}

export const CancellationOtpSchema = SchemaFactory.createForClass(CancellationOtpDocument);
CancellationOtpSchema.index({ createdAt: 1 }, { expireAfterSeconds: 1800 });
