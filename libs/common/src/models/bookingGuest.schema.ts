import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument } from '../database';

@Schema({ timestamps: true, versionKey: false })
export class BookingGuestDocument extends AbstractAdminDocument {
  @Prop({ type: String, maxLength: 255, required: false })
  fullName: string;

  @Prop({ type: String, maxLength: 255, lowercase: true, required: false })
  email: string;
}

export const BookingGuestSchema = SchemaFactory.createForClass(BookingGuestDocument);
