import { Types } from 'mongoose';
import { SchemaTypes } from 'mongoose';
import { AbstractAdminDocument } from '@app/common';
import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';

//Subscription Commission
@Schema({ timestamps: true, versionKey: false })
export class SubscriptionCommissionDocument extends AbstractAdminDocument {
  @Prop({ type: Number, required: true })
  amount: number;

  @Prop({ type: Types.Decimal128, required: true })
  value: Types.Decimal128;

  @Prop({ type: Boolean, default: true, required: true })
  isPercentage: boolean;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'BookingMasterCommissionDocument', required: true })
  commissionId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'SubscriptionDocument', required: true })
  subscriptionId: Types.ObjectId;
}

export const SubscriptionCommissionSchema = SchemaFactory.createForClass(
  SubscriptionCommissionDocument,
);
