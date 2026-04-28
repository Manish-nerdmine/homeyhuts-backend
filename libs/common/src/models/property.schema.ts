import { AbstractAdminDocument, PlanTypes } from '@app/common';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { AutoIncrementID } from '@typegoose/auto-increment';
import { Date, Document, SchemaTypes, Types } from 'mongoose';

export type PropertyDocumentType = PropertyDocument & Document;

export enum PropertyOwnerType {
  PROPERTYOWNER = 'property_owner',
  PROPERTYMANAGER = 'property_manager',
  HOTELMANAGER = 'hotel_manager',
  PROPERTYAGENT = 'property_agent',
}

export enum PropertyStatusType {
  DRAFT = 'draft',
  ACTIVATED = 'activated',
  DEACTIVATED = 'deactivated',
  DECLINED = 'declined',
  PENDINGAPPROVAL = 'pending_approval',
  PORTALREVIEWINPROGRESS = 'portal_review_in_progress',
  PROPERTYKYCINPROGRESS = 'property_kyc_in_progress',
  REQUESTEDINFO = 'requested_info',
}

export enum GstDisplayMode {
  INCLUSIVE = 'inclusive',
  EXCLUSIVE = 'exclusive',
}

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
  PROPERTYEXPERIENCE = 'property_experience',
  CANCELLATIONPOLICY = 'cancellation_policy',
  HOUSERULES = 'house_rules',
  CHECKINMETHOD = 'check_In_method',
}

@Schema({ timestamps: true, _id: true })
export class RatingDetails extends AbstractAdminDocument {
  @Prop({ type: String })
  rating: number;

  @Prop({ type: [String], default: [] })
  highlights?: string[];

  @Prop({ type: String, default: '' })
  review?: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'UserDocument', required: true })
  userId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'BookingDocument', required: true })
  bookingId: Types.ObjectId;

  @Prop({ type: Date, default: Date.now })
  ratedOn?: Date;
}

@Schema({ _id: false })
export class UserDetail {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'UserDocument', required: true })
  userId: Types.ObjectId;

  @Prop({ type: String })
  role: string;
}

@Schema({ id: false })
export class Highlights {
  label: string;
  count: number;
}

@Schema({ _id: false })
export class RatingSummary {
  totalNoOfRating: number;
  avgRating: number;
  highlights: Highlights[];
}

export class Address {
  @Prop({ type: SchemaTypes.ObjectId })
  _id: Types.ObjectId;

  @Prop({ type: String, required: false })
  address: string;

  @Prop({ type: Number, required: false })
  latitude: number;

  @Prop({ type: Number, required: false })
  longitude: number;

  @Prop({ type: String, required: false })
  city: string;

  @Prop({ type: String, required: false })
  country: string;

  @Prop({ type: String, required: false })
  pinCode: string;
}

@Schema({ _id: true })
export class managingPrices {
  @Prop({ type: SchemaTypes.ObjectId, auto: true })
  _id: Types.ObjectId;

  @Prop({ type: Boolean })
  status: boolean;

  @Prop({ type: Boolean })
  deleted: boolean;

  @Prop({ type: Date, default: Date.now })
  deletedAt: Date;

  // @Prop({ type: String, required: false })
  // priceType: string;

  @Prop({ type: SchemaTypes.Decimal128, required: false })
  price: Types.Decimal128;

  @Prop({ type: Date, required: false })
  startDate: Date;

  @Prop({ type: Date, required: false })
  endDate: Date;

  @Prop({ type: SchemaTypes.ObjectId })
  propertyId: Types.ObjectId;

  @Prop({ type: Date, default: Date.now })
  createdAt: Date;

  @Prop({ type: Date, default: Date.now })
  updatedAt: Date;
}

@Schema({ _id: true })
export class BlockDates {
  @Prop({ type: SchemaTypes.ObjectId, auto: true })
  _id: Types.ObjectId;

  @Prop({ type: Boolean })
  status: boolean;

  @Prop({ type: Boolean })
  deleted?: boolean;

  @Prop({ type: Date, default: Date.now })
  deletedAt?: Date;

  @Prop({ type: String, required: true })
  blockType: string;

  @Prop({ type: String, required: true })
  reason: string;

  @Prop({ type: Date, required: true })
  startDate: Date;

  @Prop({ type: Date, required: true })
  endDate: Date;

  @Prop({ type: SchemaTypes.ObjectId })
  propertyId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, required: false })
  bookingId?: Types.ObjectId;

  @Prop({ type: String, required: true })
  blockId: string;

  @Prop({ type: Date, default: Date.now })
  createdAt: Date;

  @Prop({ type: Date, default: Date.now })
  updatedAt: Date;
}

@Schema({ _id: false })
export class Files {
  @Prop({ type: SchemaTypes.ObjectId })
  _id: Types.ObjectId;

  @Prop({ type: Boolean })
  status: boolean;

  @Prop({ type: Boolean })
  deleted: boolean;

  @Prop({ type: Date, default: Date.now })
  deletedAt: Date;

  @Prop({ type: String })
  name?: string;

  @Prop({ type: String })
  type?: string;

  @Prop({ type: String, required: true })
  fileUrl?: string;

  @Prop({ type: String })
  extension?: string;

  @Prop({ type: String })
  fileOrder?: string;

  @Prop({ type: Date, default: Date.now })
  createdAt: Date;

  @Prop({ type: Date, default: Date.now })
  updatedAt: Date;
}

@Schema({ _id: false })
export class Settings {
  @Prop({ type: Boolean })
  status: boolean;

  @Prop({ type: Boolean })
  deleted: boolean;

  @Prop({ type: Date, default: Date.now })
  deletedAt: Date;

  @Prop({ type: SchemaTypes.ObjectId })
  propertyMasterSettingsId: Types.ObjectId;

  @Prop({ type: String, required: true })
  propertyMasterSettingsCode: string;

  @Prop({ type: SchemaTypes.Mixed, required: false })
  value: any;

  @Prop({ type: Date, default: Date.now })
  createdAt: Date;

  @Prop({ type: Date, default: Date.now })
  updatedAt: Date;
}

export class userLikes {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'UserDocument', required: false })
  userId: Types.ObjectId;

  @Prop({ type: Boolean, required: true }) // true for like, false for dislike
  status: boolean;

  @Prop({ type: Date, default: Date.now })
  createdAt: Date;

  @Prop({ type: Date, default: Date.now })
  updatedAt: Date;
}

export const managingPricesSchema = SchemaFactory.createForClass(managingPrices);

@Schema({ timestamps: true, versionKey: false })
export class PropertyDocument extends AbstractAdminDocument {
  @Prop({ type: Number, unique: true })
  propertySerialId?: number;

  @Prop({ type: String, maxLength: 100 })
  title: string;

  @Prop({ type: String })
  description: string;

  @Prop({ type: String, maxLength: 100000 })
  neighbourhood: string;

  @Prop({ type: String, enum: Object.values(PropertyOwnerType) })
  propertyOwnerType: string;

  @Prop({ type: String, maxLength: 100 })
  propertyOwnerName: string;

  @Prop({ type: String, lowercase: true })
  propertyOwnerEmail: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'PropertyTypeDocument', required: false })
  propertyTypeId?: Types.ObjectId;

  @Prop({
    type: SchemaTypes.ObjectId,
    ref: 'PropertyMasterSettingsDocument',
    required: false,
  })
  propertyMasterSettingsId?: Types.ObjectId;

  @Prop([{ type: SchemaTypes.ObjectId, ref: 'PropertyAmenitiesDocument', required: false }])
  propertyAmenitiesId?: Types.ObjectId;

  @Prop([{ type: SchemaTypes.ObjectId, ref: 'PropertyUniqueDocument', required: false }])
  propertyUniqueId?: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'AccommodationTypeDocument', required: false })
  propertyAccommodationTypeId?: Types.ObjectId;

  @Prop([{ type: SchemaTypes.ObjectId, ref: 'PropertyExperienceDocument', require: false }])
  propertyExperienceId?: Types.ObjectId;

  @Prop({ type: Boolean })
  IsSecurityCamera: boolean;

  @Prop({ type: Boolean })
  IsInstantBooking: boolean;

  @Prop({ type: String, enum: Object.values(PropertyStatusType), default: 'draft' })
  propertyStatus: string;

  @Prop({ type: String, enum: Object.values(PropertyCurrentSteps), required: true })
  propertyCurrentStep: string;

  @Prop({ type: String })
  minimumGuestAge: string;

  @Prop({ type: String })
  checkIn: Date;

  @Prop({ type: String })
  checkOut: Date;

  @Prop({ type: String })
  countryCode?: string;

  @Prop({ type: String, maxLength: 15 })
  phone: string;

  @Prop({ type: Boolean, default: false })
  IsDisplayPhone: boolean;

  @Prop({ type: String })
  checkInMethod: string;

  @Prop({ type: String })
  checkInInstruction?: string;

  @Prop({ type: String })
  defaultPrice: string;

  @Prop({ type: String })
  declinedReason: string;

  @Prop({ type: String })
  otherPropertyAmenities: string;

  @Prop({ type: String })
  manageServiceType: string;

  @Prop({ type: String })
  requestedDate: Date;

  @Prop({ type: Boolean, default: false })
  bookingVerifiedProfile: boolean;

  @Prop({ type: Boolean, default: false })
  bookingExclusiveListing: boolean;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'CompanyDocument', required: false })
  companyId?: Types.ObjectId;

  @Prop({ type: [Object], required: true })
  users: UserDetail[];

  @Prop({ type: Array })
  ratingDetails: RatingDetails[];

  @Prop({ type: Object })
  ratingSummary: RatingSummary;

  @Prop({ type: Boolean })
  agreedTermsAndConditions: boolean;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'HostUserDocument', required: true })
  hostUserId?: Types.ObjectId;

  @Prop({ type: [userLikes], default: [] })
  userLikes?: userLikes[];

  // Total count of likes
  @Prop({ type: Number, default: 0, set: (val: number) => (val <= 0 ? 0 : val) })
  likeCount?: number;

  @Prop({ type: Number, default: 0, set: (val: number) => (val <= 0 ? 0 : val) })
  shareCount?: number;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'PropertyCategoryDocument', required: false })
  propertyCategoryTypeId?: Types.ObjectId;

  @Prop({ type: [String], default: ['HHHost'] })
  confirmPipeline?: string[];

  @Prop({ type: Number, default: 0, set: (val: number) => (val <= 0 ? 0 : val) })
  bookingClick?: number;

  @Prop({ type: String, enum: Object.values(PlanTypes), default: PlanTypes.HH_MANAGED })
  planType?: string;

  @Prop({ type: String, default: 'mobile_app' })
  platefrom: string;

  @Prop({ type: Boolean, default: false })
  IsChannelManager?: boolean;

  @Prop({ type: [Settings] })
  settings: Settings[];

  @Prop({ type: Address })
  address?: Address;

  @Prop({ type: Number, default: 0 })
  viewCount: number;

  @Prop({ type: [managingPrices] })
  managingPrices?: managingPrices[];

  @Prop({ type: [BlockDates], default: [] })
  blockDates?: BlockDates[];

  @Prop({ type: [Files], default: [] })
  files: Files[];

  @Prop({ type: Number, index: true })
  featuredSortOrder?: number;

  @Prop({ type: Boolean, index: true })
  isFeatured?: boolean;

  @Prop({ type: Boolean, default: true })
  gstEnabled?: boolean;

  @Prop({ type: String, enum: Object.values(GstDisplayMode), default: GstDisplayMode.EXCLUSIVE })
  gstDisplayMode?: string;
}

export const PropertySchema = SchemaFactory.createForClass(PropertyDocument);

PropertySchema.plugin(AutoIncrementID, { field: 'propertySerialId', startAt: 1000 });
