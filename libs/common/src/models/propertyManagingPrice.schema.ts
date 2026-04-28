import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument } from '@app/common';
import { SchemaTypes, Types } from 'mongoose';

export type PropertyManagingPriceDocumentType = PropertyManagingPriceDocument & Document;

@Schema({ timestamps: true, versionKey: false })
export class PropertyManagingPriceDocument extends AbstractAdminDocument {
  @Prop({ type: SchemaTypes.Decimal128, required: true })
  price: Types.Decimal128;

  @Prop({ type: Date, required: true, default: null })
  startDate: Date;

  @Prop({ type: Date, required: true, default: null })
  endDate: Date;

  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'PropertyDocument' })
  propertyId: Types.ObjectId;
}

export const PropertyManagingPriceSchema = SchemaFactory.createForClass(
  PropertyManagingPriceDocument,
);
