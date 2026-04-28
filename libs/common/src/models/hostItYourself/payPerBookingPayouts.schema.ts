import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument, UserPayoutsDetail } from '@app/common';
import { Document, SchemaTypes } from 'mongoose';
import { Types } from 'mongoose';

@Schema({ timestamps: true })
export class PayPerBookingPayouts extends AbstractAdminDocument {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'BookingDocument' })
  bookingId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'UserDocument' })
  userId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'PropertyDocument' })
  propertyId: Types.ObjectId;

  @Prop({ type: Object, required: true })
  earningPayoutDetails: object;

  @Prop({ type: Array, required: true })
  userPayouts: UserPayoutsDetail[];
}

export const PayPerBookingPayoutsSchema = SchemaFactory.createForClass(PayPerBookingPayouts);

export type PayPerBookingPayoutsSchemaType = PayPerBookingPayouts & Document;
