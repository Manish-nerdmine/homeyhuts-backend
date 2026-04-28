import { Model, SchemaTypes, Types } from 'mongoose';
import { AutoIncrementID } from '@typegoose/auto-increment';
import { Prop, SchemaFactory, Schema } from '@nestjs/mongoose';
import { AbstractAdminDocument, TravelAgentApprovalStatus } from '@app/common';


@Schema({_id: false})
class AgentDoc {
  @Prop({ type: String, required: true })
  docUrl: string;

  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: String, required: true })
  extension: string;
} 



@Schema({ timestamps: true, versionKey: false })
export class TravelAgent extends AbstractAdminDocument {
  @Prop({ type: SchemaTypes.ObjectId, unique: true, ref: 'UserDocument' })
  user: Types.ObjectId;

  @Prop({ type: Number, unique: true })
  agentId?: number;

  @Prop({ type: Boolean, required: true })
  agentOrAgency: boolean;

  @Prop({ type: String, required: false })
  agencyName?: string;

  @Prop({ type: String, required: true })
  agentName: string;

  @Prop({ type: String, required: true })
  agentLicenceNumber: string;

  @Prop({ type: [AgentDoc], required: true })
  agentDocs: AgentDoc[];

  @Prop({ type: String, required: true })
  address1: string;

  @Prop({ type: String, required: false })
  address2?: string;

  @Prop({ type: String, required: true })
  city: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'CountryDocument', required: true })
  state: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'StateDocument', required: true })
  country: Types.ObjectId;

  @Prop({
    type: String,
    enum: Object.values(TravelAgentApprovalStatus),
    default: TravelAgentApprovalStatus.INITIATED,
  })
  agentStatus: string;
}

export const TravelAgentSchema = SchemaFactory.createForClass(TravelAgent);



export type TravelAgentDocumentType = TravelAgent & Document;

TravelAgentSchema.plugin(AutoIncrementID, { field: 'agentId', startAt: 1000 });

export interface TravelAgentDocumentModel extends Model<TravelAgent> {
  getActive(): Promise<TravelAgent[]>;
}

TravelAgentSchema.statics.getActive = async function () {
  return this.find({ status: true, deleted: false });
};

// TravelAgentSchema.statics.getActiveByUserId = async function (userId: Types.ObjectId) {
//   return this.findOne({ user: userId, status: true, deleted: false });
// };

