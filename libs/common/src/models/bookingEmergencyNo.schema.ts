import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument } from '../database';

@Schema({ timestamps: true, versionKey: false })
export class BookingEmergencyNumberDocument extends AbstractAdminDocument {
  @Prop({ type: String, maxLength: 255 })
  fullName: string;

  @Prop({ type: String })
  countryCode?: string;

  @Prop({ type: String, maxLength: 15 })
  phone: string;
}

export const BookingEmergencyNoSchema = SchemaFactory.createForClass(
  BookingEmergencyNumberDocument,
);
