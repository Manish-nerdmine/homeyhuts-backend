import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common';

@Schema({ _id: false })
export class Attachment {
  @Prop({ type: String })
  name?: string;

  @Prop({ type: String })
  url?: string;
}
@Schema({ timestamps: true, versionKey: false })
export class ArticlesContentDocument extends AbstractAdminDocument {
  @Prop({ type: String, maxLength: 100 })
  name: string;

  @Prop({ type: String, maxLength: 250, unique: true })
  title: string;

  @Prop({ type: String, unique: true })
  slug: string;

  @Prop({ type: String, unique: false })
  short_description?: string;

  @Prop({ type: String, unique: false })
  thumb_nail: string;

  @Prop({ type: String, unique: false })
  banner: string;

  @Prop({ type: String, unique: false })
  video_link?: string;

  @Prop({ type: [Attachment], default: [] })
  attachment?: Attachment[]; // Object

  @Prop({
    type: String,
    validate: {
      validator: function (value) {
        return Buffer.byteLength(value, 'utf8') <= 5 * 1024 * 1024;
      },
      message: `Text exceeds 5MB limit`,
    },
  })
  content?: string;

  @Prop({ type: SchemaTypes.ObjectId, unique: false, ref: 'ArticlesTypeDocument' })
  articlesTypeId: Types.ObjectId;
}

export const ArticlesContentSchema = SchemaFactory.createForClass(ArticlesContentDocument);
