import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common';

@Schema({ timestamps: true, versionKey: false })
export class VideoTutorialDocument extends AbstractAdminDocument {
  @Prop({ type: String, maxLength: 100 })
  name: string;

  @Prop({ type: String, maxLength: 100 })
  url: string;

  @Prop({ type: SchemaTypes.ObjectId, unique: true, ref: 'VideoTutorialTypeDocument' })
  videoTutorialTypeId: Types.ObjectId;
}

export const VideoTutorialSchema = SchemaFactory.createForClass(VideoTutorialDocument);
