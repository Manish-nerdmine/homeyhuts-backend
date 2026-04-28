import { SchemaTypes, Types } from 'mongoose';
import { AbstractDocument } from '@app/common';
import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';


@Schema({ timestamps: true, versionKey: false })
export class PropertyBookingLeadDocument extends AbstractDocument {
   
  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'PropertyDocument' })
  propertyId: Types.ObjectId;

  
  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'UserDocument' })
  userId: Types.ObjectId;

  @Prop({type: Date, required: true})
  checkInDate: Date

  @Prop({type: Date, required: true})
  checkOutDate: Date

   // Total count of likes
   @Prop({type: Number, default: 1, required: false})
   perClick?: number;

   @Prop({ Type: Boolean, default: false, required: false})
   bookingStatus?: boolean;
}

export const PropertyBookingLeadSchema = SchemaFactory.createForClass(PropertyBookingLeadDocument)
