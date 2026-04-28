import { SchemaTypes, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common';
import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';

export enum BlockType {
  BOOKING = 'booking',
  CHANNELMANAGER = 'channelManager',
  BLOCK = 'block',
  ICAL = 'ical',
  OTHEROTA = 'otherOta',
  BOOKING_REQUEST = 'booking_request',
  MANUAL_DIRECT_BOOKING = 'manualDirectBooking',
}

export type PropertyBlockDateDocumentType = PropertyBlockDateDocument & Document;

@Schema({ timestamps: true, versionKey: false })
export class PropertyBlockDateDocument extends AbstractAdminDocument {
  @Prop({ type: String, enum: Object.values(BlockType), required: true })
  blockType: BlockType;

  @Prop({ type: String, maxLength: 500 })
  reason?: string;

  @Prop({ type: Date, required: true })
  startDate: Date;

  @Prop({ type: Date, required: true })
  endDate: Date;

  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'PropertyDocument' })
  propertyId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, required: false, ref: 'BookingDocument' })
  bookingId?: Types.ObjectId;

  @Prop({ type: String })
  blockId: string;
}

export const PropertyBlockDateSchema = SchemaFactory.createForClass(PropertyBlockDateDocument);
