import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';
import { AbstractDocument } from '@app/common';

@Schema({ timestamps: true, versionKey: false })
export class UserBankDetailsDocument extends AbstractDocument {
  @Prop({ type: SchemaTypes.ObjectId, unique: true, ref: 'UserDocument', required: true })
  userId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, unique: false, ref: 'UserTypeDocument', required: true })
  userTypeId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, unique: false, ref: 'UserSubTypeDocument', required: true })
  userSubTypeId: Types.ObjectId;

  @Prop({type: String, unique: false})
  bankName: string;

  @Prop({type: String, unique: false})
  beneficiary: string;
  
  @Prop({type: String, unique: false})
  accountNumber: string;
  
  @Prop({type: String, unique: false})
  ifscCode: string;

  @Prop({type: String, unique: false})
  accountType: string;

  @Prop({type: String, unique: false})
  gstNumber?: string

  @Prop({type: String, unique: false})
  panCard?: string;

  @Prop({type: String, unique: false})
  businessName?: string;

  @Prop({type: String, unique: false})
  address1?: string;

  @Prop({type: String, unique: false})
  address2?: string;

  @Prop({type: String, unique: false})
  city?: string;

  @Prop({type: String, unique: false})
  state?: string;

  @Prop({type: String, unique: false})
  country?: string;

  @Prop({type: String, unique: false})
  pincode?: string;

  @Prop({type: String, unique: true, required: false})
  upiId?: string;


}

export const UserBankDetailsSchema = SchemaFactory.createForClass(UserBankDetailsDocument);
