import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument, PlanTypes } from '@app/common';
import { Document, Model, Types, SchemaTypes } from 'mongoose';

export enum RequestFormStatus {
  INITIATED = 'INITIATED',
  VERIFIED = 'VERIFIED',
  IN_PROGRESS = 'IN_PROGRESS',
  NEED_MORE_INFO = 'NEED_MORE_INFO',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

@Schema({ timestamps: true })
export class HostRequestFormNotes extends AbstractAdminDocument {
  @Prop({ type: String })
  note: string;
}

export const HostRequestFormNotesSchema = SchemaFactory.createForClass(HostRequestFormNotes);

@Schema({ timestamps: true })
export class HostRequestForm extends AbstractAdminDocument {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'UserDocument', required: false })
  user: Types.ObjectId;

  @Prop({
    type: String,
    enum: Object.values(RequestFormStatus),
    default: RequestFormStatus.INITIATED,
  })
  formStatus: string;

  @Prop({ type: String, enum: Object.values(PlanTypes), default: PlanTypes.HH_MANAGED })
  planType: string;

  @Prop({ type: Object })
  formData: object;

  @Prop({ type: Object })
  originalFormData: object;

  @Prop({ type: Date })
  modifiedAt: Date;

  @Prop({ type: Types.ObjectId })
  modifiedBy: Types.ObjectId;

  @Prop({ type: [HostRequestFormNotesSchema] })
  notes: HostRequestFormNotes[];

  @Prop({ type: [Object] })
  userMetadata: Array<unknown>;

  @Prop({ type: String })
  otp: string;

  @Prop({ type: Boolean, default: false })
  otpVerified: boolean;

  @Prop({ type: Boolean, default: false })
  IsListing?: boolean;

  @Prop({ type: Boolean, default: false })
  IsChannelManagerActivated?: boolean;

  @Prop({ type: Date, default: null })
  ActivationDate?: Date;

  @Prop({ type: Boolean, default: true })
  IsPaidHost?: boolean;

  @Prop({
    type: [{
      sent_at: Date,
      type: String,
      channel: String,
      status: String,
      error: String,
    }],
    default: [],
  })
  notificationLog: Array<{
    sent_at: Date;
    type: string;
    channel: string;
    status: string;
    error?: string;
  }>;
}

export const HostRequestFormSchema = SchemaFactory.createForClass(HostRequestForm);

export type HostRequestFormSchemaType = HostRequestForm & Document;

export interface HostRequestFormModel extends Model<HostRequestForm> {
  getActive(): Promise<HostRequestForm[]>;
}

HostRequestFormSchema.statics.getActive = async function (): Promise<HostRequestForm[]> {
  return this.find({ status: true, deleted: false });
};
