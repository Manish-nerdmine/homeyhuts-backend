import { SchemaTypes, Types } from 'mongoose';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

import { AbstractAdminDocument } from '../database';

@Schema({ timestamps: true, versionKey: false })
export class SubscriptionPaymentHistoryDocument extends AbstractAdminDocument {
  @Prop({ type: String })
  paymentId: string;

  @Prop({ type: String })
  paymentStatus: string;

  @Prop({ type: Object })
  paymentData: object;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'SubscriptionDocument' })
  subscriptionId: Types.ObjectId;
}

export const SubscriptionPaymentHistorySchema = SchemaFactory.createForClass(
  SubscriptionPaymentHistoryDocument,
);
