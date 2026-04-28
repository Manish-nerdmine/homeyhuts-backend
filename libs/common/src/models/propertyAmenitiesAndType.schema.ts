import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument } from '@app/common';
import { SchemaTypes, Types } from 'mongoose';

export type PropertyAmenitiesAndTypeDocumentType = PropertyAmenitiesAndTypeDocument & Document;

@Schema({ timestamps: true, versionKey: false })
export class PropertyAmenitiesAndTypeDocument extends AbstractAdminDocument {
  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'PropertyAmenitiesDocument' })
  amenitiesId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'PropertyAmenitiesTypeDocument' })
  amenitiesTypeId: Types.ObjectId;

  @Prop({ type: Boolean, default: false })
  amenitiesShow: boolean;
}

export const PropertyAmenitiesAndTypeSchema = SchemaFactory.createForClass(
  PropertyAmenitiesAndTypeDocument,
);
