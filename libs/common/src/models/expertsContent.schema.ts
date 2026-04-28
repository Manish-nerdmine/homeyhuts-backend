import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument } from '@app/common';

@Schema({ timestamps: true, versionKey: false })
export class ExpertContactDocument extends AbstractAdminDocument {
  @Prop({ type: String, maxLength: 100 })
  email: string;

  @Prop({ type: String, maxLength: 100 })
  name: string;

  @Prop({ type: String, maxLength: 100 })
  language: string;

  @Prop({ type: String, maxLength: 100 })
  code: string;
}

export const ExpertContactSchema = SchemaFactory.createForClass(ExpertContactDocument);
