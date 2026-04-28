import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';
import { AbstractDocument } from '@app/common';
import { UserAddressDocument } from './userAddress.schema';
import { AutoIncrementID } from '@typegoose/auto-increment';

export enum VerificationStatusType {
  PENDING = 'pending',
  SUBMITTED = 'submitted',
  VERIFIED = 'verified', // Add more type here if needed
}

export enum SignupType {
  SIGNUPWITHPHONE = 'signupwithphone',
  SIGNUPWITHEMAIL = 'signupwithemail',
  CREATENEWUSER = 'createnewuser',
}

export type UserDocumentType = UserDocument & Document;

@Schema({ timestamps: true, versionKey: false })
export class UserDocument extends AbstractDocument {
  @Prop({ type: Number })
  accountId?: number;

  @Prop({
    type: String,
    virtual: true,
  })
  formattedAccountId?: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'UserTypeDocument' })
  userType: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'UserSubTypeDocument' })
  userSubType: Types.ObjectId;

  @Prop({ type: String, required: true, maxLength: 100 })
  firstName: string;

  @Prop({ type: String, maxLength: 100 })
  middleName?: string;

  @Prop({ type: String, required: false, maxLength: 100 })
  lastName?: string;

  @Prop({ type: String, required: false, maxLength: 100 })
  preferredName?: string;

  @Prop({ type: String, required: false, maxLength: 255 })
  countryCode?: string;

  @Prop({ type: String, unique: true, maxLength: 15, sparse: true })
  phone?: string;

  @Prop({ type: String, lowercase: true, unique: true, maxLength: 255, sparse: true })
  email?: string;

  @Prop({ type: Date, required: false })
  dateOfBirth?: Date;

  @Prop({ type: String, required: false, maxLength: 500, select: false, default: null })
  password?: string;

  @Prop({ type: Boolean, default: false })
  isAdmin?: boolean;

  @Prop({ type: Boolean, default: false })
  isSuperAdmin?: boolean;

  @Prop({ type: Date, default: null })
  lastLoggedIn?: Date;

  @Prop({ type: String, maxLength: 25 })
  profession?: string;

  @Prop({ type: String, maxLength: 150 })
  hobbies?: string;

  @Prop({ type: String, maxLength: 25 })
  pets?: string;

  @Prop({ type: String, maxLength: 25 })
  school?: string;

  @Prop({ type: String, maxLength: 50 })
  language?: string;

  @Prop({ type: String, maxLength: 500 })
  description?: string;

  @Prop({
    type: String,
    enum: Object.values(VerificationStatusType),
    default: VerificationStatusType.PENDING,
  })
  verificationStatus?: string;

  @Prop({ type: UserAddressDocument, required: false })
  address?: UserAddressDocument;

  @Prop({ type: Boolean, default: false })
  isEmailVerified?: boolean;

  @Prop({ type: Boolean, default: false })
  isPhoneVerified?: boolean;

  @Prop({ type: Date, default: null })
  isDeactivatedAt?: Date;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'UserSubTypeDocument', default: null })
  isDeactivatedBy?: Types.ObjectId;

  @Prop({ type: String, maxLength: 200 })
  deactivateReason?: string;

  @Prop({ type: String, maxLength: 200 })
  declinedReason?: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'CompanyDocument', default: null })
  companyId?: Types.ObjectId;
}

export const UserSchema = SchemaFactory.createForClass(UserDocument);

UserSchema.index({ phone: 1 }, { unique: true, sparse: true });
UserSchema.index({ email: 1 }, { unique: true, sparse: true });

UserSchema.plugin(AutoIncrementID, { field: 'accountId', startAt: 1000 });

UserSchema.pre('save', async function (next) {
  if (this.accountId && !this.formattedAccountId) {
    this.formattedAccountId = `${this.accountId}`;
  }
  if (this.email == null) {
    this.email = undefined;
  }
  next();
});
