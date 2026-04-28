import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument } from '@app/common';
import { SchemaTypes, Types } from 'mongoose';

export type PropertyAddressDocumentType = PropertyAddressDocument & Document;

@Schema({ timestamps: true, versionKey: false })
export class PropertyAddressDocument extends AbstractAdminDocument {
  @Prop({ type: String, required: true, maxLength: 150 })
  address: string;

  @Prop({ type: Number, maxLength: 50, required: true })
  latitude: number;

  @Prop({ type: Number, maxLength: 50, required: true })
  longitude: number;

  @Prop({ type: String, maxLength: 100 })
  landmark: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'CountryDocument', required: true })
  country: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'StateDocument', required: true })
  state: Types.ObjectId;

  @Prop({ type: String, required: true })
  city: string;

  @Prop({ type: String, required: false })
  googleCity: string;

  @Prop({ type: String, maxlength: 20, required: true })
  pincode: string;

  @Prop({type: String , required: false})
  googleurl?: string; 

  @Prop({ type: Boolean })
  IsShowLocation: boolean;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'PropertyDocument', required: true })
  propertyId: Types.ObjectId;

  @Prop({
    type: [Number],
    required: true,
  })
  geoLocation: number[];
}

export const PropertyAddressSchema = SchemaFactory.createForClass(PropertyAddressDocument);
