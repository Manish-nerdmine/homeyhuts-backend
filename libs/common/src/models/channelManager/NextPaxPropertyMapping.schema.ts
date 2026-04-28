import { Document } from 'mongoose';
import { Model, SchemaTypes, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common/database';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

class Address {
  @Prop({ type: String })
  apt: string;

  @Prop({ type: String, required: true })
  city: string;

  @Prop({ type: String, required: true })
  countryCode: string;

  @Prop({ type: String, required: true })
  street: string;

  @Prop({ type: String, required: true })
  postalCode: string;

  @Prop({ type: String })
  state: string;

  @Prop({ type: String })
  region: string;
}

class CheckInOutTimes {
  @Prop({ type: String, required: true })
  checkInFrom: string;

  @Prop({ type: String, required: true })
  checkInUntil: string;

  @Prop({ type: String, required: true })
  checkOutFrom: string;

  @Prop({ type: String, required: true })
  checkOutUntil: string;
}

class GeoLocation {
  @Prop({ type: Number, required: true })
  latitude: number;

  @Prop({ type: Number, required: true })
  longitude: number;
}

class General {
  @Prop({ type: Number })
  minOccupancy: number;

  @Prop({ type: Address, required: true })
  address: Address;

  @Prop({ type: CheckInOutTimes, required: true })
  checkInOutTimes: CheckInOutTimes;

  @Prop({ type: String })
  classification: string;

  @Prop({ type: String })
  licenseCode: string;

  @Prop({ type: Date })
  licenseDate: Date;

  @Prop({ type: String })
  baseCurrency: string;

  @Prop({ type: String })
  typeCode: string;

  @Prop({ type: Number })
  numberOfUnits: number;

  @Prop({ type: GeoLocation })
  geoLocation: GeoLocation;

  @Prop({ type: Number })
  maxPets: number;

  @Prop({ type: String })
  name: string;

  @Prop({ type: Number })
  maxAdults: number;

  @Prop({ type: Number })
  maxOccupancy: number;
}

class Fee {
  @Prop({ type: String })
  feeCode: string;

  @Prop({ type: String })
  chargeType: string;

  @Prop({ type: String })
  chargeMode: string;

  @Prop({ type: String })
  currency: string;

  @Prop({ type: Date })
  fromDate: Date;

  @Prop({ type: Date })
  untilDate: Date;

  @Prop({ type: Number })
  amountFlat: number;

  @Prop({ type: Boolean })
  isTaxable: boolean;

  @Prop({ type: Number })
  applicableTaxPerc: number;

  @Prop({ type: [String] })
  includedChannels: string[];
}

class Tax {
  @Prop({ type: String })
  taxCode: string;

  @Prop({ type: Date })
  fromDate: Date;

  @Prop({ type: Date })
  untilDate: Date;

  @Prop({ type: Number })
  amountPercentage: number;

  @Prop({ type: Boolean })
  rentIncluded: boolean;

  @Prop({ type: [String] })
  excludedChannels: string[];
}

class Image {
  @Prop({ type: String })
  typeCode: string;

  @Prop({ type: String })
  url: string;

  @Prop({ type: Number })
  displayPriority: number;

  @Prop({ type: String })
  caption: string;

  @Prop({ type: Date })
  lastUpdated: Date;
}

class NearestPlace {
  @Prop({ type: String })
  typeCode: string;

  @Prop({ type: Object })
  distance: Record<string, number>;
}

class Amenity {
  @Prop({ type: String })
  typeCode: string;

  @Prop({ type: [String] })
  attributes: string[];
}

class Description {
  @Prop({ type: String })
  typeCode: string;

  @Prop({ type: String })
  language: string;

  @Prop({ type: String })
  text: string;
}

class SubroomItem {
  @Prop({ type: String })
  itemCode: string;

  @Prop({ type: Number })
  itemCount: number;

  @Prop({ type: Number })
  itemCapacity: number;
}

class Subroom {
  @Prop({ type: String })
  typeCode: string;

  @Prop({ type: Number })
  sequenceNumber: number;

  @Prop({ type: Number })
  sizeSqMeters: number;

  @Prop({ type: [SubroomItem] })
  items: SubroomItem[];
}

class ParkingPolicies {
  @Prop({ type: String })
  indoorParking: string;

  @Prop({ type: String })
  parkingType: string;

  @Prop({ type: String })
  parkingReservation: string;

  @Prop({ type: String })
  valetParking: string;

  @Prop({ type: String })
  parkingCost: string;
}

class GuestExpectation {
  @Prop({ type: String })
  instructions: string;

  @Prop({ type: String })
  expectation: string;

  @Prop({ type: String })
  status: string;
}

class GenericCancellationPolicy {
  @Prop({ type: Number })
  cancellationPolicyId: number;

  @Prop({ type: [String] })
  applicableChannels: string[];
}

class ChildrenPolicies {
  @Prop({ type: Number })
  highChairsPrice: number;

  @Prop({ type: Number })
  highChairsAvailable: number;

  @Prop({ type: Number })
  babyCotsAvailable: number;

  @Prop({ type: Number })
  childrenCost: number;

  @Prop({ type: Number })
  childrenAge: number;

  @Prop({ type: String })
  childrenCostType: string;

  @Prop({ type: Number })
  childrenCostAge: number;

  @Prop({ type: Number })
  childrenLimit: number;

  @Prop({ type: String })
  additionalInfoChildren: string;

  @Prop({ type: Number })
  infantsAge: number;

  @Prop({ type: Number })
  babyCotsPrice: number;

  @Prop({ type: Boolean })
  childrenAllowed: boolean;

  @Prop({ type: Boolean })
  childrenLimitPerAdult: boolean;
}

class GuestInformation {
  @Prop({ type: Boolean })
  addressRequirement: boolean;

  @Prop({ type: [String] })
  depositCollectionMethod: string[];

  @Prop({ type: Boolean })
  contactNumberRequirement: boolean;

  @Prop({ type: Number })
  depositCollectionTime: number;

  @Prop({ type: Number })
  damageDepositAmount: number;

  @Prop({ type: [String] })
  depositReturnMethod: string[];

  @Prop({ type: String })
  keyCollectionMethod: string;

  @Prop({ type: String })
  depositReturnTime: string;

  @Prop({ type: [String] })
  keyHandoverDays: string[];

  @Prop({ type: String })
  guestBookingTypes: string;

  @Prop({ type: String })
  keyHandoverTime: string;

  @Prop({ type: String })
  damageDepositRequirement: string;

  @Prop({ type: String })
  keyAlternateLocation: string;
}

class SpecificCancellationPolicy {
  @Prop({ type: String })
  channelId: string;

  @Prop({ type: String })
  channelPolicyId: string;
}

class HouseRules {
  @Prop({ type: String })
  quietHoursStartTime: string;

  @Prop({ type: Boolean })
  eventsAllowed: boolean;

  @Prop({ type: String })
  guestDocumentationRequired: string;

  @Prop({ type: String })
  eventsAdditionalInfo: string;

  @Prop({ type: Number })
  minAgeRequirement: number;

  @Prop({ type: Number })
  maxAgeRequirement: number;

  @Prop({ type: String })
  curfewStartTime: string;

  @Prop({ type: String })
  additionalInfoHouseRules: string;

  @Prop({ type: String })
  quietHoursEndTime: string;

  @Prop({ type: String })
  curfewEndTime: string;
}

class SmokingPolicies {
  @Prop({ type: String })
  smokingAllowed: string;

  @Prop({ type: Boolean })
  nonSmokingOption: boolean;
}

class InternetPolicies {
  @Prop({ type: String })
  internetAvailable: string;

  @Prop({ type: String })
  wifiAvailable: string;

  @Prop({ type: String })
  internetCost: string;
}

class PetsPolicies {
  @Prop({ type: String })
  additionalInfoPets: string;

  @Prop({ type: String })
  petsAllowed: string;

  @Prop({ type: Number })
  maxPets: number;
}

class CancellationPolicy {
  @Prop({ type: ParkingPolicies })
  parkingPolicies: ParkingPolicies;

  @Prop({ type: [GuestExpectation] })
  guestExpectations: GuestExpectation[];

  @Prop({ type: [GenericCancellationPolicy] })
  genericCancellationPolicies: GenericCancellationPolicy[];

  @Prop({ type: ChildrenPolicies })
  childrenPolicies: ChildrenPolicies;

  @Prop({ type: GuestInformation })
  guestInformation: GuestInformation;

  @Prop({ type: [SpecificCancellationPolicy] })
  specificCancellationPolicies: SpecificCancellationPolicy[];

  @Prop({ type: HouseRules })
  houseRules: HouseRules;

  @Prop({ type: SmokingPolicies })
  smokingPolicies: SmokingPolicies;

  @Prop({ type: InternetPolicies })
  internetPolicies: InternetPolicies;

  @Prop({ type: PetsPolicies })
  petsPolicies: PetsPolicies;
}

@Schema({ timestamps: true, versionKey: false })
export class SupplierProperty extends AbstractAdminDocument {
  @Prop({ type: String, required: true })
  supplierPropertyId: string;

  @Prop({ type: String, required: true })
  propertyManager: string;

  @Prop({ type: String, required: false })
  parentId: string;

  @Prop({ type: General, required: true })
  general: General;

  @Prop({ type: [Fee] })
  fees: Fee[];

  @Prop({ type: [Tax] })
  taxes: Tax[];

  @Prop({ type: [Image] })
  images: Image[];

  @Prop({ type: [NearestPlace] })
  nearestPlaces: NearestPlace[];

  @Prop({ type: [Amenity] })
  amenities: Amenity[];

  @Prop({ type: [Description] })
  descriptions: Description[];

  @Prop({ type: [Subroom] })
  subrooms: Subroom[];

  @Prop({ type: CancellationPolicy })
  cancellationPolicy: CancellationPolicy;
}

@Schema({ timestamps: true, versionKey: false })
export class NextPaxPropertyMapping extends AbstractAdminDocument {
  @Prop({ type: String, required: true, index: true })
  propertyManagerId: string;

  @Prop({ type: String, required: true, index: true })
  NextPaxPropertyId: string;

  @Prop({ type: SchemaTypes.ObjectId, required: true })
  PropertyId: Types.ObjectId;

  @Prop({ type: SupplierProperty })
  data: SupplierProperty;
}
export const NextPaxPropertyMappingSchema = SchemaFactory.createForClass(NextPaxPropertyMapping);

export type NextPaxPropertyMappingSchemaType = NextPaxPropertyMapping & Document;

export interface NextPaxPropertyMappingModel extends Model<NextPaxPropertyMapping> {
  getActive(): Promise<NextPaxPropertyMapping[]>;
}

NextPaxPropertyMappingSchema.statics.getActive = async function (): Promise<
  NextPaxPropertyMapping[]
> {
  return this.find({ status: true, deleted: false });
};
