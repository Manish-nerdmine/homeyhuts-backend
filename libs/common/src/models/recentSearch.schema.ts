import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type RecentSearchDocument = RecentSearch & Document;

@Schema({ _id: false })
export class RecentSearchLocation {
  @Prop({ type: String })
  placeId?: string;

  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: String })
  city?: string;

  @Prop({ type: Number })
  lat?: number;

  @Prop({ type: Number })
  lng?: number;

  // Exact map bounds for re-triggering search
  @Prop({ type: Number })
  neLat?: number;

  @Prop({ type: Number })
  neLng?: number;

  @Prop({ type: Number })
  swLat?: number;

  @Prop({ type: Number })
  swLng?: number;

  @Prop({ type: String })
  placeType?: string;
}

@Schema({ _id: false })
export class RecentSearchDates {
  @Prop({ type: Date })
  checkIn?: Date;

  @Prop({ type: Date })
  checkOut?: Date;
}

@Schema({ _id: false })
export class RecentSearchGuests {
  @Prop({ type: Number, required: true, default: 1 })
  adults: number;

  @Prop({ type: Number, required: true, default: 0 })
  children: number;

  @Prop({ type: Number, required: true, default: 0 })
  infants: number;

  @Prop({ type: Number, required: true, default: 0 })
  pets: number;
}

@Schema({ _id: false })
export class RecentSearchFilters {
  @Prop({ type: Number })
  priceMin?: number;

  @Prop({ type: Number })
  priceMax?: number;

  @Prop({ type: [String] })
  propertyType?: string[];
}

@Schema({ _id: false })
export class RecentSearchPriceSnapshot {
  @Prop({ type: Number })
  minPrice?: number;

  @Prop({ type: String })
  currency?: string;

  @Prop({ type: Date })
  capturedAt?: Date;
}

@Schema({ timestamps: true })
export class RecentSearch {
  @Prop({ type: Types.ObjectId, ref: 'User', index: true })
  userId?: Types.ObjectId;

  @Prop({ type: String, required: true, index: true })
  sessionId: string;

  @Prop({ type: RecentSearchLocation, required: true })
  location: RecentSearchLocation;

  @Prop({ type: RecentSearchDates, required: true })
  dates: RecentSearchDates;

  @Prop({ type: RecentSearchGuests, required: true })
  guests: RecentSearchGuests;

  @Prop({ type: RecentSearchFilters })
  filters?: RecentSearchFilters;

  @Prop({ type: RecentSearchPriceSnapshot })
  priceSnapshot?: RecentSearchPriceSnapshot;

  // Optional: automatically delete after 90 days. We index createdAt with expires.
  @Prop({ type: Date, expires: 60 * 60 * 24 * 90, default: Date.now })
  createdAt: Date;

  @Prop({ type: Date })
  updatedAt: Date;
}

export const RecentSearchSchema = SchemaFactory.createForClass(RecentSearch);

// Indexing for deduplication and fast queries
RecentSearchSchema.index({ userId: 1, createdAt: -1 });
RecentSearchSchema.index({ sessionId: 1, createdAt: -1 });
