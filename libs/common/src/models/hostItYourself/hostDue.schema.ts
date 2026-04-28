import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import * as mongoose from 'mongoose';
import { AbstractAdminDocument, DueTypes, DueStatus } from '@app/common';

@Schema({ timestamps: true })
export class HostInvoiceAndReceiptCounter extends AbstractAdminDocument {
  @Prop({ type: Number })
  invoice: number;

  @Prop({ type: Number })
  receipt: number;
}

export const HostInvoiceAndReceiptCounterSchema = SchemaFactory.createForClass(
  HostInvoiceAndReceiptCounter,
);

export type HostInvoiceAndReceiptCounterSchemaType = HostInvoiceAndReceiptCounter &
  mongoose.Document;

export interface HostInvoiceAndReceiptCounterModel
  extends mongoose.Model<HostInvoiceAndReceiptCounter> {
  generateInvoiceNumber(): Promise<string>;
  generateReceiptNumber(): Promise<string>;
}

HostInvoiceAndReceiptCounterSchema.statics.generateReceiptNumber = async function (): Promise<string> {
  const result = await this.findOneAndUpdate(
    {},
    { $inc: { receipt: 1 } },
    { new: true, upsert: true }
  );
  // Format the receipt number with leading zeros (6 digits)
  const formattedNumber = result.receipt.toString().padStart(6, '0');
  return `HHREC${formattedNumber}`;
};

HostInvoiceAndReceiptCounterSchema.statics.generateInvoiceNumber = async function (): Promise<string> {
  const result = await this.findOneAndUpdate(
    {},
    { $inc: { invoice: 1 } },
    { new: true, upsert: true }
  );
  // Format the invoice number with leading zeros (6 digits)
  const formattedNumber = result.invoice.toString().padStart(6, '0');
  return `HHINV${formattedNumber}`;
};

@Schema({ timestamps: true })
export class HostDueProperty extends AbstractAdminDocument {
  @Prop({ type: mongoose.Schema.Types.ObjectId, required: true })
  propertyId: mongoose.Types.ObjectId;

  @Prop({ type: Date, required: true })
  validFrom: Date;

  @Prop({ type: Date, required: true })
  validTo: Date;

  @Prop({ required: true })
  price: mongoose.Types.Decimal128;

  @Prop({ required: true })
  tax: mongoose.Types.Decimal128;

  @Prop({ required: true })
  total: mongoose.Types.Decimal128;
}


export class HostDuePropertyChannelManager extends AbstractAdminDocument {
  @Prop({ type: mongoose.Schema.Types.ObjectId, required: true })
  propertyId: mongoose.Types.ObjectId;

  @Prop({ type: Date, required: true })
  validFrom: Date;

  @Prop({ type: Date, required: true })
  validTo: Date;

  @Prop({ required: true })
  price: mongoose.Types.Decimal128;

  @Prop({ required: true })
  tax: mongoose.Types.Decimal128;

  @Prop({ required: true })
  total: mongoose.Types.Decimal128;
}

export const HostDuePropertySchema = SchemaFactory.createForClass(HostDueProperty);
export const HostDuePropertyChannelManagerSchema = SchemaFactory.createForClass(HostDuePropertyChannelManager);

@Schema({ timestamps: true })
export class HostDue extends AbstractAdminDocument {
  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'HostUserDocument', required: false })
  host?: mongoose.Types.ObjectId;

  @Prop({ type: String })
  hostName: string;

  @Prop({ type: String })
  hostEmail: string;

  @Prop({ type: String })
  hostPhone: string;

  @Prop({ type: String })
  hostAddress: string;

  @Prop({ type: String })
  invoiceId: string;

  @Prop({ type: String })
  receiptId: string;

  @Prop({ type: String, required: false })
  razorpaySubscriptionId?: string;

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'HostPlanSetting', required: true })
  hostPlanSetting: mongoose.Types.ObjectId;

  @Prop({ type: [HostDuePropertySchema], required: false })
  propertiesUnderSubscription: HostDueProperty[];


  @Prop({ type: [HostDuePropertyChannelManagerSchema], required: false })
  propertiesUnderChannelManager: HostDuePropertyChannelManager[];

  @Prop({ type: String, enum: Object.values(DueTypes), default: DueTypes.PLAN_DUE })
  dueType: string;

  @Prop({ type: String, enum: Object.values(DueStatus), default: DueStatus.CREATED })
  dueStatus: string;

  @Prop({ type: Date, required: true })
  dueFromDate: Date;

  @Prop({ type: Date })
  dueToDate: Date;

  @Prop({ type: Date, required: true })
  dueDate: Date;

  @Prop({ type: Date, required: true })
  billDate: Date;

  @Prop({ required: true })
  amount: mongoose.Types.Decimal128;

  @Prop({ required: true })
  tax: mongoose.Types.Decimal128;

  @Prop({ required: true })
  totalAmount: mongoose.Types.Decimal128;

  @Prop({ required: false })
  channelManagerAmount?: mongoose.Types.Decimal128;

  @Prop({ required: false })
  channelManagerTax?: mongoose.Types.Decimal128;

  @Prop({ type: String, required: false, default: null })
  paymentId: string;

  @Prop({ type: Date, required: false, default: null })
  paymentDate: Date;

  @Prop({ type: Object, required: false })
  paymentData: object;

  @Prop({ type: String, required: true })
  paymentStatus: string;

  @Prop({ type: [Object], required: false })
  paymentTimeline: object[];

  @Prop({ type: [Object], required: false })
  paymentLog: Array<{
    timestamp: Date;
    status: string;
    paymentId?: string;
    paymentMethod?: string;
    amount?: number;
    transactionId?: string;
    gatewayResponse?: object;
    errorMessage?: string;
    notes?: string;
  }>;

  @Prop({ type: [Object], required: false })
  notificationLog: Array<{
    timestamp: Date;
    type: string; // 'email' | 'whatsapp' | 'sms'
    channel: string; // 'reminder' | 'payment_success' | 'payment_failed' | 'trial_ending'
    recipient: string;
    status: string; // 'sent' | 'failed' | 'delivered' | 'read'
    messageId?: string;
    templateName?: string;
    content?: object;
    errorMessage?: string;
  }>;

  @Prop({ type: Number, required: false })
  propertyListCount: number;

  @Prop({ type: String, required: false })
  paymentLink?: string;

  @Prop({ type: String, required: false })
  razorpayPaymentLinkId?: string;
}

export const HostDueSchema = SchemaFactory.createForClass(HostDue);

export type HostDueSchemaType = HostDue & mongoose.Document;

export interface HostDueModel extends mongoose.Model<HostDue> {
  getActive(): Promise<HostDue[]>;
}

HostDueSchema.statics.getActive = async function (): Promise<HostDue[]> {
  return this.find({ status: true, deleted: false });
};
