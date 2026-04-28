import { SchemaTypes, Types } from 'mongoose';
import { AbstractDocument } from '@app/common';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

export type propertyViewCountDocumentType = PropertyViewCountDocument & Document;

@Schema({ versionKey: false, timestamps: true })
export class PropertyViewCountDocument extends AbstractDocument {
  @Prop({ type: Number, required: true })
  infoViewCount: number;

  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'PropertyDocument' })
  propertyId: Types.ObjectId;
}

export const PropertyViewCountSchema = SchemaFactory.createForClass(PropertyViewCountDocument);
