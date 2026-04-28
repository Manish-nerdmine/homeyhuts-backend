import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument } from '../database';
import { SchemaTypes, Types } from 'mongoose';

@Schema({ timestamps: true, versionKey: false })
export class BookingTimelineDocument extends AbstractAdminDocument {
  @Prop({ type: String })
  date: Date;

  @Prop({ type: String })
  description: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'BookingStatusDocument' })
  StatusId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'BookingDocument' })
  bookingId: Types.ObjectId;
}

export const BookingTimelineSchema = SchemaFactory.createForClass(BookingTimelineDocument);
