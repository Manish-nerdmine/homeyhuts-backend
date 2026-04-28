import { Model, Document, Types, SchemaTypes } from 'mongoose';
import { AbstractAdminDocument } from '@app/common/database';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ timestamps: true, versionKey: false })
export class NextPaxBookingInfoLog extends AbstractAdminDocument {
  @Prop({ type: String, required: true })
  propertyManager: string;

  @Prop({ type: String, required: true })
  nextPaxPropertyId: string;

  @Prop({ type: SchemaTypes.ObjectId, required: true })
  hhPropertyId: Types.ObjectId;

  @Prop({ type: String, required: true })
  bookingId: string;

  @Prop({ type: Object, required: true })
  request: object;

  @Prop({ type: Object, required: true })
  response: object;
}

export const NextPaxBookingInfoLogSchema = SchemaFactory.createForClass(NextPaxBookingInfoLog);

export type NextPaxBookingInfoLogDocument = NextPaxBookingInfoLog & Document;

export interface NextPaxBookingInfoLogModel extends Model<NextPaxBookingInfoLog> {
  getActive(): Promise<NextPaxBookingInfoLog[]>;
}

NextPaxBookingInfoLogSchema.statics.getActive = async function (): Promise<
  NextPaxBookingInfoLog[]
> {
  return this.find({ status: true, deleted: false });
};
