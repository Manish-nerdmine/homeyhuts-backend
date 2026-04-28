import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument } from '@app/common';

@Schema({ timestamps: true, versionKey: false })
export class VideoTutorialTypeDocument extends AbstractAdminDocument {
  @Prop({ type: String, maxLength: 100 })
  name: string;

  @Prop({ type: String, maxLength: 100 })
  code: string;
}
export const VideoTutorialTypeSchema = SchemaFactory.createForClass(VideoTutorialTypeDocument);
