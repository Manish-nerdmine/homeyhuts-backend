import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common';

@Schema({ timestamps: true, versionKey: false })
export class HostUserDocument extends AbstractAdminDocument {
  @Prop({ type: SchemaTypes.ObjectId, unique: true, ref: 'UserDocument' })
  user: Types.ObjectId;

  @Prop({ type: String, required: false, default: 'PAY_PER_BOOKING' })
  planType?: string;

  @Prop({ type: String, maxLength: 80 })
  employeeId?: string;

  @Prop({ type: String, unique: true })
  hostReferralCode: string;

  @Prop({ type: Object, required: false, default: {} })
  bankDetails?: object;

  @Prop({ type: Boolean, default: false })
  isServiceProvider?: boolean;

  @Prop({ 
    type: String, 
    enum: ['trial', 'active', 'suspended', 'cancelled', 'pending'],
    default: 'trial'
  })
  subscriptionStatus?: string;
}

export const HostUserSchema = SchemaFactory.createForClass(HostUserDocument);
