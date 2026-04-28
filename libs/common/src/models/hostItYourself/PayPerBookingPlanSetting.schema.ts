import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import * as mongoose from 'mongoose';

import {
  AbstractAdminDocument,
  HostRequestForm,
} from '@app/common';


@Schema({ timestamps: true })
export class PropertiesUnderpayPerBooking extends AbstractAdminDocument {
  @Prop({ type: mongoose.Schema.Types.ObjectId, required: true })
  propertyId: mongoose.Types.ObjectId;

  @Prop({ type: Date, required: true })
  validFrom: Date;

  @Prop({ type: Date, required: true })
  validTo: Date;
}




export const PropertiesUnderpayPerBookingSchema =
  SchemaFactory.createForClass(PropertiesUnderpayPerBooking);


@Schema({ timestamps: true })
export class PayPerBookingHostPlanSetting extends AbstractAdminDocument {
  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'HostUserDocument', required: true })
  host: mongoose.Types.ObjectId;

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'HostRequestForm', required: false })
  hostRequestForm?: HostRequestForm;


  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'PayPerBookingPlan', required: true })
  payPerBookingPlanId:  mongoose.Types.ObjectId;

  @Prop({ type: Date, required: true })
  startDate: Date;

  @Prop({ type: String, required: false})
  rezeypayUserAccountId?: string;


  @Prop({ type: String, required: false })
  razorpayBankDetailsId?: string

  @Prop({ type: [PropertiesUnderpayPerBookingSchema], required: false })
  propertiesUnderpayperBooking: PropertiesUnderpayPerBooking[];

}

export const PayPerBookingHostPlanSettingSchema = SchemaFactory.createForClass(PayPerBookingHostPlanSetting);

export type HostPlanSettingPayPerBookingSchemaType = PayPerBookingHostPlanSetting & mongoose.Document;

export interface PayPerBookingHostPlanSettingModel extends mongoose.Model<PayPerBookingHostPlanSetting> {
  getActive(): Promise<PayPerBookingHostPlanSettingModel[]>;
}

PayPerBookingHostPlanSettingSchema.statics.getActive = async function (): Promise<PayPerBookingHostPlanSetting[]> {
  return this.find({ status: true, deleted: false });
};
