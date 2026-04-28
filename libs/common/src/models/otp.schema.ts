import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { AbstractDocument } from '@app/common';

export enum OtpType {
  Verification = 'verification',
  Login = 'login',
  Signup = 'signup',
  EmailVerification = 'emailVerification',
  BookingCancelled = 'bookingCancelled',
}

@Schema({ timestamps: true, versionKey: false })
export class OtpDocument extends AbstractDocument {
  @Prop({ type: String, enum: OtpType })
  type: OtpType;

  @Prop({ type: String, required: false, maxLength: 15 })
  phone?: string;

  @Prop({ type: String, required: false })
  email?: string;

  @Prop()
  otp: string;

  @Prop({ type: Date, required: true })
  valiteTill?: Date;
}
export const OtpSchema = SchemaFactory.createForClass(OtpDocument);
OtpSchema.index({ createdAt: 1 }, { expireAfterSeconds: 300 });
