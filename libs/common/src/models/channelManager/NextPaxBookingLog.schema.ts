import { Model, Document } from 'mongoose';
import { AbstractAdminDocument } from '@app/common/database';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ timestamps: true, versionKey: false })
export class NextPaxBookingLog extends AbstractAdminDocument {
  @Prop({ type: String, required: true })
  propertyManager: string;

  @Prop({ type: Object, required: true })
  request: object;

  @Prop({ type: Array, required: true })
  response: Object[];
}

export const NextPaxBookingLogSchema = SchemaFactory.createForClass(NextPaxBookingLog);

export type NextPaxBookingLogDocument = NextPaxBookingLog & Document;

export interface NextPaxBookingLogModel extends Model<NextPaxBookingLog> {
  getActive(): Promise<NextPaxBookingLog[]>;
}

NextPaxBookingLogSchema.statics.getActive = async function (): Promise<NextPaxBookingLog[]> {
  return this.find({ status: true, deleted: false });
};
