import { SchemaTypes, Types } from 'mongoose';
import { AbstractDocument } from '@app/common';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

export type propertyFilesDocumentType = PropertyFilesDocument & Document;

export enum PropertyFileType {
  PROPERTYIMAGE = 'property_image',
  PROPERTYCOVER = 'property_cover',
  PROPERTYVERIFICATION = 'property_verification',
  PROPERTYVIDEO = 'property_video',
}

@Schema({ versionKey: false, timestamps: true })
export class PropertyFilesDocument extends AbstractDocument {
  @Prop({ type: String, required: true, maxlength: 150 })
  name: string;

  @Prop({ type: String, maxlength: 350, required: false })
  captions: string;

  @Prop({ type: String, enum: Object.values(PropertyFileType), required: true })
  type: string;

  @Prop({ type: String, required: true })
  fileUrl: string;

  @Prop({ type: String, required: true })
  extension: string;

  @Prop({ type: Number, required: true })
  fileOrder: number;

  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'PropertyDocument' })
  propertyId: Types.ObjectId;
}

export const PropertyFilesSchema = SchemaFactory.createForClass(PropertyFilesDocument);
