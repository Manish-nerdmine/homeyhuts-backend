import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { AbstractDocument } from '@app/common';

export enum EnumValues {
  YES = 'yes',
  NO = 'no',
}

@Schema()
export class Campaign extends AbstractDocument {
  @Prop({ required: true })
  fullName: string;

  @Prop({ required: true, lowercase: true })
  email: string;

  @Prop({ required: true })
  ageGroup: string;

  @Prop({ required: true })
  countryCode: string;

  @Prop({ required: true })
  contactNumber: string;

  @Prop({ type: String })
  numberOfPropertiesManaged?: string;

  @Prop({ type: String })
  managementService: string;

  @Prop({ type: Array })
  propertyType?: string[];

  @Prop({ type: Boolean })
  isPropertyOwner?: boolean;

  @Prop({ type: Array })
  states?: string[];

  @Prop({ type: Array })
  cities?: string[];

  @Prop({ type: String })
  propertyManagementName?: string;

  @Prop({ type: String })
  currentPropertyHostingPlatform?: string;

  @Prop({ type: String, enum: Object.values(EnumValues) })
  serviceProvider?: string;

  @Prop({ type: String, enum: Object.values(EnumValues) })
  needsHelpWithInteriorDesign?: string;

  @Prop({ type: String, enum: Object.values(EnumValues) })
  needsHelpWithProfessionalPhotography?: string;
}

export const CampaignSchema = SchemaFactory.createForClass(Campaign);
