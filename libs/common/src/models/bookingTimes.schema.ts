import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument } from '../database';
import { SchemaTypes, Types } from 'mongoose';

@Schema({ timestamps: true, versionKey: false })
export class BookingTimesDocument extends AbstractAdminDocument {
  @Prop({ type: String })
  date: Date;

  @Prop({ type: String })
  from: Date;

  @Prop({ type: String })
  to: Date;

  @Prop({ type: String })
  bookingStatus: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'BookingDocument' })
  bookingId: Types.ObjectId;
}

export const BookingTimesSchema = SchemaFactory.createForClass(BookingTimesDocument);
