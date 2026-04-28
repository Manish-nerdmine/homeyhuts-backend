import { AbstractAdminDocument } from '@app/common/database';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

interface generalSocialMediaPropertyManagerData {
  name: string;
  url: string;
}

interface generalHostInformationTranslationsPropertyManagerData {
  [key: string]: {
    translation: string;
    default: boolean;
  };
}

interface generalContactPropertyManagerData {
  firstName: string;
  lastName: string;
  middleName: string;
  telephone: string;
  email: string;
  mobilePhone: string;
  address: string;
  postalCode: string;
  city: string;
  state: string;
  region: string;
  country: string;
  title: string;
  role: string;
}

interface generalRatesAndAvailabilitySettingsPropertyManagerData {
  defaultMinStay: number;
  monthLength: number;
  maxBookingOffset: number;
  defaultMaxStay: number;
  minBookingOffset: number;
}

interface generalInvoiceDetailsPropertyManagerData {
  entityPostalCode: string;
  lastName: string;
  mobile: string;
  taxNumber: string;
  telephone: string;
  entityRegion: string;
  entityAddress2: string;
  entityAddress1: string;
  firstName: string;
  bicSwiftCode: string;
  entityCountry: string;
  entityState: string;
  registrationNumber: string;
  entityName: string;
  ibanAccountNumber: string;
  entityCity: string;
  email: string;
}

interface generalPropertyManagerData {
  website: string;
  address: string;
  acceptedPaymentMethods: string[];
  checkInOutTimes: {
    checkInFrom: string;
    checkInUntil: string;
    checkOutFrom: string;
    checkOutUntil: string;
  };
  city: string;
  companyState: string;
  hostInformation: string;
  logoUrl: string | undefined;
  termsAndConditions: string;
  acceptedCurrencies: string[];
  mainCurrency: string;
  faviconUrl: string | undefined;
  companyRegion: string;
  companyEmail: string;
  companyPhone: string;
  countryCode: string;
  hostInformationTranslations: generalHostInformationTranslationsPropertyManagerData;
  socialMediaLinks: generalSocialMediaPropertyManagerData[];
  spokenLanguages: string[];
  companyPostalCode: string;
}

@Schema({ timestamps: true, versionKey: false })
export class NextPaxPropertyManagerData extends AbstractAdminDocument {
  @Prop({ type: String, required: true })
  companyName: string;

  @Prop({ type: Object, required: true })
  general: generalPropertyManagerData;

  @Prop({ type: Object, required: true })
  contacts: generalContactPropertyManagerData;

  @Prop({ type: Object, required: true })
  ratesAndAvailabilitySettings: generalRatesAndAvailabilitySettingsPropertyManagerData;

  @Prop({ type: Object, required: true })
  invoiceDetails: generalInvoiceDetailsPropertyManagerData;
}

export const NextPaxPropertyManagerDataSchema = SchemaFactory.createForClass(
  NextPaxPropertyManagerData,
);
export type NextPaxPropertyManagerDataSchemaType = NextPaxPropertyManagerData & Document;

export interface NextPaxPropertyManagerDataModel extends Model<NextPaxPropertyManagerData> {
  getActive(): Promise<NextPaxPropertyManagerData[]>;
}

NextPaxPropertyManagerDataSchema.statics.getActive = async function (): Promise<
  NextPaxPropertyManagerData[]
> {
  return this.find({ status: true, deleted: false });
};

@Schema({ timestamps: true, versionKey: false })
export class NextPaxPMCancellationPolicy extends AbstractAdminDocument {
  cancellationPolicy: string;

  cancellationId: NumberConstructor;
}

export const NextPaxPMCancellationPolicySchema = SchemaFactory.createForClass(
  NextPaxPMCancellationPolicy,
);
export type NextPaxPMCancellationPolicySchemaType = NextPaxPMCancellationPolicy & Document;

export interface NextPaxPMCancellationPolicyModel extends Model<NextPaxPMCancellationPolicy> {
  getActive(): Promise<NextPaxPMCancellationPolicy[]>;
}

interface adminUsers {
  adminUserId: Types.ObjectId;
  assignedBy: Types.ObjectId;
  status: boolean;
  assignedAt: Date;
}

@Schema({ timestamps: true, versionKey: false })
export class NextPaxPropertyManager extends AbstractAdminDocument {
  @Prop({ type: String, required: true, index: true })
  propertyManagerId: string;

  @Prop({ type: Object, required: true, index: true })
  adminUsers: adminUsers[];

  @Prop({ type: NextPaxPropertyManagerDataSchema })
  data: NextPaxPropertyManagerData;

  @Prop({ type: Object, required: true })
  policies: Object;

  @Prop({ type: Object, required: false })
  channels?: Object;
}

export const NextPaxPropertyManagerSchema = SchemaFactory.createForClass(NextPaxPropertyManager);
export type NextPaxPropertyManagerSchemaType = NextPaxPropertyManager & Document;

export interface NextPaxPropertyManagerModel extends Model<NextPaxPropertyManager> {
  getActive(): Promise<NextPaxPropertyManager[]>;
}

NextPaxPropertyManagerSchema.statics.getActive = async function (): Promise<
  NextPaxPropertyManager[]
> {
  return this.find({ status: true, deleted: false });
};
