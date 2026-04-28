import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument } from '@app/common';

@Schema({ timestamps: true, versionKey: false })
export class ContectDocument extends AbstractAdminDocument {
  @Prop({ type: String, maxLength: 100 })
  firstName: string;

  @Prop({ type: String, maxLength: 250 })
  lastName: string;

  @Prop({ type: String, maxLength: 250 })
  email: string;

  @Prop({ type: String, maxLength: 250 })
  phone: string;

  @Prop({ type: String, maxLength: 250 })
  message: string;
}

export const ContactSchema = SchemaFactory.createForClass(ContectDocument);
