import { Document, Model, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common/database';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

// Sub-schema for Period
class Period {
  @Prop({ type: Date, required: true })
  arrivalDate: Date;

  @Prop({ type: Date, required: true })
  departureDate: Date;
}

// Sub-schema for Occupancy
class Occupancy {
  @Prop({ type: Number, required: true })
  adults: number;

  @Prop({ type: Number, required: true })
  children: number;

  @Prop({ type: Number, required: true })
  babies: number;

  @Prop({ type: Number, required: true })
  pets: number;
}

// Sub-schema for StayPrice
class StayPrice {
  @Prop({ type: Number, required: true })
  amount: number;

  @Prop({ type: String, required: true })
  currency: string;
}

// Sub-schema for MainBooker
class MainBooker {
  @Prop({ type: String, required: true })
  surname: string;

  @Prop({ type: String, required: true })
  letters: string;

  @Prop({ type: String, required: true })
  titleCode: string;

  @Prop({ type: String, required: true })
  firstName: string;

  @Prop({ type: String, required: true })
  countryCode: string;

  @Prop({ type: String, required: true })
  language: string;

  @Prop({ type: String, required: true })
  zipCode: string;

  @Prop({ type: String, required: true })
  houseNumber: string;

  @Prop({ type: String, required: true })
  street: string;

  @Prop({ type: String, required: true })
  place: string;

  @Prop({ type: String, required: true })
  phoneNumber: string;

  @Prop({ type: String, required: true })
  email: string;

  @Prop({ type: Date, required: true })
  dateOfBirth: Date;
}

// Sub-schema for Payment
class Payment {
  @Prop({ type: String, required: true })
  type: string;
}

// Sub-schema for Article
class Article {
  @Prop({ type: String, required: true })
  code: string;

  @Prop({ type: Number, required: true })
  pricePerUnit: number;

  @Prop({ type: String, required: true })
  currency: string;

  @Prop({ type: Number, required: true })
  amount: number;
}

// Main Schema
@Schema({ timestamps: true, versionKey: false })
export class PropertyBooking extends AbstractAdminDocument {
  @Prop({ type: String, default: 'propertyBooking' })
  query: string;

  @Prop({ type: String, required: true })
  bookingNumber: string;

  @Prop({ type: String, required: true })
  propertyManager: string;

  @Prop({ type: String, required: true })
  channelPartnerReference: string;

  @Prop({ type: String, required: true })
  supplierPropertyId: string;

  @Prop({ type: String, required: true })
  channelId: string;

  @Prop({ type: String, required: true })
  propertyId: string;

  @Prop({ type: Number, required: true })
  rateplanId: number;

  @Prop({ type: String })
  remarks: string;

  @Prop({ type: Period, required: true })
  period: Period;

  @Prop({ type: Occupancy, required: true })
  occupancy: Occupancy;

  @Prop({ type: StayPrice, required: true })
  stayPrice: StayPrice;

  @Prop({ type: MainBooker, required: true })
  mainBooker: MainBooker;

  @Prop({ type: Payment, required: true })
  payment: Payment;

  @Prop({ type: [Article], required: true })
  articles: Article[];
}

export const NextPaxBookingSchema = SchemaFactory.createForClass(PropertyBooking);

export type NextPaxBookingSchemaType = PropertyBooking & Document;

export interface NextPaxBookingCollectionModel extends Model<PropertyBooking> {
  getActive(): Promise<PropertyBooking[]>;
}

NextPaxBookingSchema.statics.getActive = async function (): Promise<PropertyBooking[]> {
  return this.find({ status: true, deleted: false });
};

@Schema({ timestamps: true, versionKey: false })
export class NextPaxPropertyBooking extends AbstractAdminDocument {
  @Prop({ type: String, required: true, index: true })
  propertyManagerId: string;

  @Prop({ type: String, required: true, index: true })
  NextPaxPropertyId: string;

  @Prop({ type: Types.ObjectId, required: true })
  HHPropertyId: Types.ObjectId;

  @Prop({ type: String, required: true, index: true })
  HHBookingId: string;

  @Prop({ type: NextPaxBookingSchema })
  data: PropertyBooking;
}

export const NextPaxPropertyBookingSchema = SchemaFactory.createForClass(NextPaxPropertyBooking);

export type NextPaxPropertyBookingSchemaType = NextPaxPropertyBooking & Document;

export interface NextPaxPropertyBookingModel extends Model<NextPaxPropertyBooking> {
  getActive(): Promise<NextPaxPropertyBooking[]>;
}

NextPaxPropertyBookingSchema.statics.getActive = async function (): Promise<
  NextPaxPropertyBooking[]
> {
  return this.find({ status: true, deleted: false });
};
