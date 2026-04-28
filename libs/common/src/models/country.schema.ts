import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument, AbstractDocument } from '@app/common';
import { SchemaTypes, Types } from 'mongoose';

export type CountryDocumentType = CountryDocument &
  StateDocument &
  CityDocument &
  TimeZoneDocument &
  Document;

@Schema({ timestamps: true, versionKey: false })
export class TimeZoneDocument extends AbstractDocument {
  @Prop({ type: String, required: true, maxLength: 100 })
  zoneName: string;

  @Prop({ type: Number, required: true })
  gmtOffset: number;

  @Prop({ type: String, required: true, maxLength: 100 })
  gmtOffsetName: string;

  @Prop({ type: String, required: true, maxLength: 100 })
  abbreviation: string;

  @Prop({ type: String, required: true, maxLength: 100 })
  tzName: string;
}
export const TimeZoneSchema = SchemaFactory.createForClass(TimeZoneDocument);

@Schema({ timestamps: true, versionKey: false })
export class CityDocument extends AbstractDocument {
  @Prop({ type: String, required: true, maxLength: 100 })
  name: string;

  @Prop({ type: Number, required: true, maxLength: 50 })
  latitude: number;

  @Prop({ type: Number, required: true, maxLength: 50 })
  longitude: number;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'CountryDocument' })
  country: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'StateDocument' })
  state: Types.ObjectId;
}

export const CitySchema = SchemaFactory.createForClass(CityDocument);

@Schema({ timestamps: true, versionKey: false })
export class StateDocument extends AbstractDocument {
  @Prop({ type: String, required: true, maxLength: 100 })
  name: string;

  @Prop({ type: String, required: true, maxLength: 50 })
  state_code: string;

  @Prop({ type: Number, maxLength: 50 })
  latitude?: number;

  @Prop({ type: Number, maxLength: 50 })
  longitude?: number;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'CountryDocument' })
  country: Types.ObjectId;
}
export const StateSchema = SchemaFactory.createForClass(StateDocument);

@Schema({ timestamps: true, versionKey: false })
export class CountryDocument extends AbstractAdminDocument {
  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: String, required: true, maxLength: 20 })
  iso3: string;

  @Prop({ type: String, required: true, maxLength: 20 })
  iso2: string;

  @Prop({ type: String, required: true, maxLength: 20 })
  numericCode: string;

  @Prop({ type: String, required: true, maxLength: 50 })
  phoneCode: string;

  @Prop({ type: String, maxLength: 100 })
  capital?: string;

  @Prop({ type: String, required: true, maxLength: 20 })
  currency: string;

  @Prop({ type: String, required: true, maxLength: 100 })
  currencyName: string;

  @Prop({ type: String, required: true, maxLength: 20 })
  currencySymbol: string;

  @Prop({ type: String, required: true, maxLength: 20 })
  tld: string;

  @Prop({ type: String, maxLength: 50 })
  native?: string;

  @Prop({ type: String, maxLength: 100 })
  region?: string;

  @Prop({ type: String, maxLength: 100 })
  subregion?: string;

  @Prop({ type: String, required: true, maxLength: 100 })
  nationality: string;

  @Prop({ type: [TimeZoneSchema], default: [] })
  timezones: TimeZoneDocument[]; //array  Embedded

  @Prop({ type: Object, required: true })
  translations: object; // Object

  @Prop({ type: Number, required: true, maxLength: 50 })
  latitude: number;

  @Prop({ type: Number, required: true, maxLength: 50 })
  longitude: number;

  @Prop({ type: String, required: true, maxLength: 100 })
  emoji: string;

  @Prop({ type: String, required: true, maxLength: 100 })
  emojiU: string;
}

export const CountrySchema = SchemaFactory.createForClass(CountryDocument);
