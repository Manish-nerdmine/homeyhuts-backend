import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import * as mongoose from 'mongoose';

import {
  AbstractAdminDocument,
} from '@app/common';

@Schema({ timestamps: true })
export class RazorpayBankDetails extends AbstractAdminDocument {

    @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'HostUserDocument', required: true })
    host: mongoose.Types.ObjectId;

    @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'UserDocument', required: true })
    user: mongoose.Types.ObjectId;

    @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'CreateRazorpayAccount', required: true })
    rezeypayUserAccountId: mongoose.Types.ObjectId;

    @Prop({ type: String, required: true })
    accountNumber: string;
    
    @Prop({ type: String, required: true })
    ifscCode: string;

    @Prop({ type: String, required: true })
    accountHolderName: string;

    @Prop({ type: String, required: true })
    accountHolderType: string;

    @Prop({type: Object, required: false})  
    payload?: object;
    
    @Prop({ type: String, required: false })
    razorpayBankDetailsId: string;

    @Prop({ type: Object, required: false })
    razorpayBankDetailsResponse?: object;
}

export const RazorpayBankDetailsSchema = SchemaFactory.createForClass(RazorpayBankDetails);

export type RazorpayBankDetailsSchemaType = RazorpayBankDetails & mongoose.Document;

export interface RazorpayBankDetailsModel extends mongoose.Model<RazorpayBankDetails> {
  getActive(): Promise<RazorpayBankDetails[]>;
}