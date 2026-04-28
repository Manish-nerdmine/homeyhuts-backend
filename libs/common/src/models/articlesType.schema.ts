import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument } from '@app/common';

@Schema({ timestamps: true, versionKey: false })
export class ArticlesTypeDocument extends AbstractAdminDocument {
  @Prop({ type: String, maxLength: 100 })
  name: string;

  @Prop({ type: String, maxlength: 100, unique: true })
  code: string;
}

export const ArticlesTypeSchema = SchemaFactory.createForClass(ArticlesTypeDocument);
