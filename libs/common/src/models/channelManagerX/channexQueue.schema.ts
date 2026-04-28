import { Model, Document, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common/database';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ timestamps: true })
export class ChannexQueue extends AbstractAdminDocument {
  @Prop({ type: String, required: true })
  propertyId: string;

  @Prop({ type: Object, required: true })
  payload: any;

  @Prop({ type: Boolean, default: false })
  isProcessed: boolean;

  @Prop({ type: String, enum: ['availability', 'rate'] })
  type: string;

  @Prop()
  errorMessage?: string;
}

export const ChannexQueueSchema = SchemaFactory.createForClass(ChannexQueue);

export type channexQueueDocumentType = ChannexQueue & Document;

export interface ChannexQueueModel extends Model<ChannexQueue> {
  getActive(): Promise<ChannexQueue[]>;
}

ChannexQueueSchema.statics.getActive = async function (): Promise<ChannexQueue[]> {
  return this.find({ status: true, deleted: false });
};
