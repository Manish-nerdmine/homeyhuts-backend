import { AbstractAdminDocument } from '@app/common';
import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false })
export class PropertyInformation {
  @Prop({ type: String })
  propertyType: string;

  @Prop({ type: String })
  address: string;

  @Prop({ type: String })
  state: string;

  @Prop({ type: String })
  city: string;

  @Prop({ type: String, lowercase: false })
  propertyOwner: string;

  @Prop({ type: String, lowercase: false })
  business: string;

  @Prop({ type: String, lowercase: false })
  propertyPlatform: string;

  @Prop({ type: String })
  link: string;
}
@Schema({ timestamps: true, versionKey: false })
export class PropertyPatnerListDocument extends AbstractAdminDocument {
  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: String, required: true })
  phone: string;

  @Prop({ type: String, required: true })
  countryCode: string;

  @Prop({ type: String, required: true })
  email: string;

  @Prop({ type: String, required: true })
  propertyService: string;

  @Prop({ type: Number, required: false })
  propertyManage: number;

  @Prop({ type: String, required: false })
  serviceProvider: string;

  @Prop({ type: [PropertyInformation], default: [] })
  propertyInformation?: PropertyInformation[];
}

export const PropertyPatnerListSchema = SchemaFactory.createForClass(PropertyPatnerListDocument);
