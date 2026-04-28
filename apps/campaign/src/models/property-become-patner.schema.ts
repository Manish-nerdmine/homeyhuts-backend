import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common';

@Schema()
export class Reference {
  @Prop({ required: false })
  name?: string;

  @Prop({ required: false })
  phone?: string;
}

@Schema()
export class PropertyManagement {
  @Prop({ required: true })
  yearsOfExperience: string;

  @Prop({ type: [String], required: true })
  platforms: string[];

  @Prop({ required: true })
  computerSkill: string;

  @Prop()
  preferredService?: string;

  @Prop()
  otherSkill?: string;

  @Prop()
  additionalInfo?: string;
}

@Schema()
export class PropertyBecomePatnerDocument extends AbstractAdminDocument {
  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: String, required: true })
  email: string;

  @Prop({ type: String, required: true })
  phone: string;

  @Prop({ type: String, required: true })
  address: string;

  @Prop({ type: String, required: true })
  city: string;

  @Prop({ type: String, required: true })
  state: string;

  @Prop({ type: String })
  companyName?: string;

  @Prop({ type: PropertyManagement, required: true })
  propertyManagement: PropertyManagement;

  @Prop({ type: [Reference], required: false, default: [] })
  references: Reference[];
}

export const PropertyBecomePatnerSchema = SchemaFactory.createForClass(
  PropertyBecomePatnerDocument,
);
