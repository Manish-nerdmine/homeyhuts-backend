import { Document, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common/database';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ timestamps: true })
export class ChannexQueueUpdates extends AbstractAdminDocument {
  @Prop({ type: [Types.ObjectId], required: true })
  queueIds: Types.ObjectId[];

  @Prop({ type: Boolean, default: false })
  isProcessed: boolean;

  @Prop({ type: String, enum: ['availability', 'rate'] })
  type: string;

  @Prop({ type: String, required: true })
  propertyId: string;

  @Prop({ type: Object, required: false })
  error?: any;
}

export const ChannexQueueUpdatesSchema = SchemaFactory.createForClass(ChannexQueueUpdates);

export type channexQueueUpdatesDocumentType = ChannexQueueUpdates & Document;
