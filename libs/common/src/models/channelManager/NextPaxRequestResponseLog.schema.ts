import { Model, Document, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common/database';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

export enum ApiMethods {
  GET = 'GET',
  POST = 'POST',
  PUT = 'PUT',
  PATCH = 'PATCH',
  DELETE = 'DELETE',
}

@Schema({ timestamps: true, versionKey: false })
export class NextPaxRequestResponseLog extends AbstractAdminDocument {
  @Prop({ type: String, enum: Object.values(ApiMethods), required: true })
  method: string;

  @Prop({ type: String, required: true })
  endPoint: string;

  @Prop({ type: String, required: false })
  requestId: string;

  @Prop({ type: String, required: false })
  nextPaxPropertyId?: string;

  @Prop({ type: Types.ObjectId, required: false })
  hhPropertyId?: Types.ObjectId;

  @Prop({ type: String, required: false })
  propertyManagerId?: string;

  @Prop({ type: Object, required: true })
  request: object;

  @Prop({ type: Object, required: true })
  response: object;
}

export const NextPaxRequestResponseLogSchema =
  SchemaFactory.createForClass(NextPaxRequestResponseLog);

export type NextPaxRequestResponseLogDocument = NextPaxRequestResponseLog & Document;

export interface NextPaxRequestResponseLogModel extends Model<NextPaxRequestResponseLog> {
  getActive(): Promise<NextPaxRequestResponseLog[]>;
}

NextPaxRequestResponseLogSchema.statics.getActive = async function (): Promise<
  NextPaxRequestResponseLog[]
> {
  return this.find({ status: true, deleted: false });
};

// For Build
