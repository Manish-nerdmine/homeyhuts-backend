import { Model, Document, SchemaTypes, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common/database';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ timestamps: true, versionKey: false })
export class NextPaxCreateBookingLog extends AbstractAdminDocument {
  @Prop({ type: String, required: true })
  propertyManager: string;

  @Prop({ type: String, required: true })
  nextPaxPropertyId: string;

  @Prop({ type: SchemaTypes.ObjectId, required: true })
  hhPropertyId: Types.ObjectId;

  @Prop({ type: Object, required: true })
  request: object;

  @Prop({ type: Object, required: true })
  response: Object;
}

export const NextPaxCreateBookingLogSchema = SchemaFactory.createForClass(NextPaxCreateBookingLog);

export type NextPaxCreateBookingLogDocument = NextPaxCreateBookingLog & Document;

export interface NextPaCreateBookingLogModel extends Model<NextPaxCreateBookingLog> {
  getActive(): Promise<NextPaxCreateBookingLog[]>;
}

NextPaxCreateBookingLogSchema.statics.getActive = async function (): Promise<
  NextPaxCreateBookingLog[]
> {
  return this.find({ status: true, deleted: false });
};
