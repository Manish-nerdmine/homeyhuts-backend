import { AbstractAdminDocument } from '@app/common';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import mongoose, { SchemaTypes, Types } from 'mongoose';

export type PropertyRatingDocumentType = PropertyRatingDocument & Document;

@Schema({ timestamps: false, versionKey: false })
export class PropertyRatingDocument extends AbstractAdminDocument {

  @Prop({ type: SchemaTypes.ObjectId, ref: 'PropertyDocument' })
  propertyId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'UserDocument' })
  userId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'BookingDocument' })
  bookingId: Types.ObjectId;

  @Prop({ type: SchemaTypes.Mixed })
  user: any;

  @Prop({ type: SchemaTypes.String })
  review: string;

  @Prop({ type: SchemaTypes.Number })
  rating: number;

  @Prop({
    type: mongoose.Schema.Types.Mixed,
  })
  highlights: string[];

  @Prop({ type: SchemaTypes.Date })
  ratedOn: Date;
}


export const PropertyRatingSchema = SchemaFactory.createForClass(PropertyRatingDocument);

// add index on propertyId and userId
PropertyRatingSchema.index({ propertyId: 1, userId: 1 });
// add index on bookingId
PropertyRatingSchema.index({ bookingId: 1 });