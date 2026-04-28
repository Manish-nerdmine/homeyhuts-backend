import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import * as mongoose from 'mongoose';

import {
  AbstractAdminDocument,
} from '@app/common';


@Schema({timestamps: true})
export class CreateRazorpayAccount extends AbstractAdminDocument {

    @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'HostUserDocument', required: true })
    host: mongoose.Types.ObjectId;

    @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'UserDocument', required: true })
    user: mongoose.Types.ObjectId;

    @Prop({type: String, required: true})
    name: string;

    @Prop({type: String, required: true})
    email: string;

    @Prop({type: Number, required: true})
    phone: string;

    @Prop({type: String, required: true})
    type: string;

    @Prop({type: String, required: false})
    reference?: string;

    @Prop({type: Object, required: false})  
    payload?: object;

    @Prop({type:Array, required: false})
    notes?: Array<{key: string, value: string}>;

    @Prop({type: String, required: false})
    rezorpayAccountId?: string

    @Prop({type: Object, required: false })
    RazerpayAccountResponse?: object

}

export const CreateRazorpayAccountSchema = SchemaFactory.createForClass(CreateRazorpayAccount)

export type CreateRazorpayAccountSchemaType = CreateRazorpayAccount & mongoose.Document;

export interface CreateRazorpayAccountModel extends mongoose.Model<CreateRazorpayAccount> {
  getActive(): Promise<CreateRazorpayAccount[]>;
}

CreateRazorpayAccountSchema.statics.getActive = async function (): Promise<CreateRazorpayAccount[]> {
  return this.find({ status: true, deleted: false });
};