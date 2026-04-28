import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { AbstractDocument } from '@app/common';
import { SchemaTypes, Types } from 'mongoose';
import { ObjectId } from 'mongodb';

export type UserAddressDocumentType = UserAddressDocument & Document;

@Schema({ timestamps: true, versionKey: false })
export class UserAddressDocument extends AbstractDocument {
  @Prop({ type: String, maxlength: 100, required: true })
  addressOne: string;

  @Prop({ type: String, maxlength: 100 })
  addressTwo?: string;

  @Prop({
    type: SchemaTypes.ObjectId,
    ref: 'CountryDocument',
    required: false,
    default: null,
    set: (value) => {
      return value ? new ObjectId(value) : null;
    },
  })
  country?: Types.ObjectId;

  @Prop({
    type: SchemaTypes.ObjectId,
    ref: 'StateDocument',
    required: false,
    default: null,
    set: (value) => {
      return value ? new ObjectId(value) : null;
    },
  })
  state?: Types.ObjectId;

  @Prop({ type: String, maxlength: 150 })
  city: string;

  @Prop({ type: String, maxlength: 10, required: true })
  pincode: number;
}

export const UserAddressSchema = SchemaFactory.createForClass(UserAddressDocument);
