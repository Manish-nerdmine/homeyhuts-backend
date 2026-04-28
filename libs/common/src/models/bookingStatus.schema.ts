import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument } from '../database';

@Schema({ timestamps: true, versionKey: false })
export class BookingStatusDocument extends AbstractAdminDocument {
  @Prop({ type: String })
  name: string;

  @Prop({ type: String })
  code: string;

  @Prop({ type: String })
  description: string;
}

export const BookingStatusSchema = SchemaFactory.createForClass(BookingStatusDocument);
