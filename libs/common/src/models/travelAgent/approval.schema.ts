import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { Document, Model, SchemaTypes, Types } from 'mongoose';
import { AutoIncrementID } from '@typegoose/auto-increment';
import { AbstractAdminDocument, TravelAgentApprovalStatus } from '@app/common';

@Schema({ timestamps: true, versionKey: false })
export class Approval extends AbstractAdminDocument {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'UserDocument', required: true })
  user: Types.ObjectId;


  @Prop({ type: Number, unique: true })
  applicationId?: number;

  @Prop({ type: Object, required: false })
  applicationData?: Record<string, any>;

  @Prop({
    type: [{ docURL: { type: String, required: true } }],
    required: true,
    _id: false,
  })
  applicationDocs: Array<{ docURL: string }>;

  @Prop({
    type: String,
    enum: Object.values(TravelAgentApprovalStatus),
    default: TravelAgentApprovalStatus.INITIATED,
    required: true,
  })
  applicationStatus: TravelAgentApprovalStatus;

  @Prop({ type: String })
  remark: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'UserSubTypeDocument' })
  approvedBy?: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'UserSubTypeDocument' })
  rejectedBy?: Types.ObjectId;
}

export const ApprovalSchema = SchemaFactory.createForClass(Approval);

export type ApprovalSchemaType = Approval & Document;

ApprovalSchema.plugin(AutoIncrementID, { field: 'applicationId', startAt: 1000 });

export interface ApprovalModel extends Model<Approval> {
  getActive(): Promise<Approval[]>;
}

ApprovalSchema.statics.getActive = async function (): Promise<Approval[]> {
  return this.find({ status: true, deleted: false });
};


