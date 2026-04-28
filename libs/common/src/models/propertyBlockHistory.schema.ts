import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument } from '@app/common';
import { SchemaTypes, Types } from 'mongoose';

export type PropertyBlockHistoryDocumentType = PropertyBlockHistoryDocument & Document;

export enum BlockHistoryType {
  BLOCK = 'block',
  UNBLOCK = 'unblock',
  BOOK = 'hhbook',
  CANCEL_BOOK = 'hhcancelbook',
}

export enum BlockTransactionType {
  BLOCK = 'block',
  NEXTPAXBLOCK = 'nextpaxBlock',
  CLUSTER = 'cluster',
}

export enum BlockDetailsStatus {
  SUCCESS = 'success',
  FAILED = 'failed',
}

export enum NextpaxBlockDetailsStatus {
  NOT_CONNECTED = 'notconnected',
  SUCCESS = 'success',
  FAILED = 'failed',
}

export enum ClusterBlockDetailsStatus {
  NOT_CONNECTED = 'notconnected',
  CONNECTED = 'connected',
}

@Schema({ _id: false })
export class BlockDetails {
  @Prop({ type: String, required: true, enum: Object.values(BlockDetailsStatus) })
  status: string;

  @Prop({ type: Object, required: false, default: {} })
  meta: Record<string, any>;
}

@Schema({ _id: false })
export class NextPaxBlockDetails {
  @Prop({ type: String, required: true, enum: Object.values(NextpaxBlockDetailsStatus) })
  status: string;

  @Prop({ type: Object, required: false, default: {} })
  meta: Record<string, any>;
}

@Schema({ _id: false })
export class ClusterMappingDetails {
  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'PropertyDocument' })
  propertyId: Types.ObjectId;

  @Prop({ type: String, required: true, enum: Object.values(BlockDetailsStatus) })
  hhblockStatus: string;

  @Prop({ type: String, required: true, enum: Object.values(NextpaxBlockDetailsStatus) })
  nextpaxBlockStatus: string;

  @Prop({ type: Object, required: false, default: {} })
  meta: Record<string, any>;
}

@Schema({ _id: false })
export class ClusterDetails {
  @Prop({ type: SchemaTypes.ObjectId, required: true })
  clusterId: Types.ObjectId;

  @Prop({ type: String, required: true, enum: Object.values(ClusterBlockDetailsStatus) })
  status: string;

  @Prop({ type: Object, required: false, default: {} })
  meta: Record<string, any>;

  @Prop({ type: Array, required: false, default: [] })
  mappingDetails: ClusterMappingDetails[];
}

@Schema({ _id: false })
export class BlockTransactions {
  @Prop({ type: String, required: true, enum: Object.values(BlockTransactionType) })
  type: string;

  @Prop({ type: Object, required: false })
  blockDetails: BlockDetails;

  @Prop({ type: Object, required: false })
  nextpaxBlockDetails: NextPaxBlockDetails;

  @Prop({ type: Object, required: false })
  clusterDetails: ClusterDetails;
}

@Schema({ timestamps: true, versionKey: false })
export class PropertyBlockHistoryDocument extends AbstractAdminDocument {
  @Prop({ type: String, required: true, enum: Object.values(BlockHistoryType) })
  type: string;

  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'PropertyDocument' })
  propertyId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, required: false, ref: 'BookingDocument' })
  bookingId?: Types.ObjectId;

  @Prop({ type: Array, default: [] })
  transactions: BlockTransactions[];
}

export const PropertyBlockHistorySchema = SchemaFactory.createForClass(
  PropertyBlockHistoryDocument,
);
