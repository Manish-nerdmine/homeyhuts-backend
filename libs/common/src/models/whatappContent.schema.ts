import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument } from '@app/common';

@Schema({ timestamps: true, versionKey: false })
export class WhataapContentDocument extends AbstractAdminDocument {
  @Prop({ type: String, maxLength: 100 })
  name: string;

  @Prop({ type: String, maxLength: 100 })
  url: string;

  @Prop({ type: String, maxlength: 100 })
  code: string;

  @Prop({ type: String, maxlength: 12 })
  phone: string;
}

export const WhataapContentSchema = SchemaFactory.createForClass(WhataapContentDocument);
