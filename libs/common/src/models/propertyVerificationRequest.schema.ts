import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument } from '@app/common';
import { SchemaTypes, Types } from 'mongoose';

export enum PropertyCurrentSteps {
  PROPERTYTYPE = 'property_type',
  ACCOMMODATIONTYPE = 'accommodation_type',
  PROPERTYOWNER = 'property_owner',
  PROPERTYADDRESS = 'property_address',
  PROPERTYADDRESSDETAIL = 'property_address_detail',
  PROPERTYPHOTO = 'property_photo',
  PROPERTYPROOF = 'property_proof',
  ABOUTPROPERTY = 'about_property',
  AMENITIES = 'amenities',
  UNIQUEABOUTPROPERTY = 'unique_about_property',
  PROPERTYTITLE = 'property_title',
  PROPERTYNEIGHBOURHOOD = 'property_neighbourhood',
  PROPERTYPRICE = 'property_price',
  CHECKINOUT = 'check_in_out',
  SECURITYCAMERA = 'security_camera',
  INSTANTBOOKING = 'instant_booking',
  PUBLISHPROPERTY = 'publish_property',
}

export type PropertyVerificationRequestDocumentType = PropertyVerificationRequestDocument &
  Document;
@Schema({ timestamps: true, versionKey: false })
export class PropertyVerificationRequestDocument extends AbstractAdminDocument {
  @Prop({ type: String, maxLength: 500 })
  reason: string;

  @Prop({ type: String, enum: Object.values(PropertyCurrentSteps) })
  propertyCurrentStep: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'PropertyDocument', required: true })
  propertyId: Types.ObjectId;
}

export const PropertyVerificationRequestSchema = SchemaFactory.createForClass(
  PropertyVerificationRequestDocument,
);
