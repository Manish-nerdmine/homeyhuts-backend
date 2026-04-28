import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';
import { AbstractAdminDocument, PropertyUserAgrmentType } from '@app/common';

@Schema({ timestamps: true, versionKey: false })
export class PropertyUserAgrementDocument extends AbstractAdminDocument {
  @Prop({ type: String, maxLength: 80 })
  name: string;

  @Prop({ type: String, unique: false })
  propertyAddress: string;

  @Prop({ type: String, unique: false })
  phone: string;

  @Prop({ type: String, unique: false })
  email: string;

  @Prop({ type: String, unique: false })
  serviceType: string;

  @Prop({ type: Date, unique: false })
  dateTime: Date;

  @Prop({ type: String, enum: Object.values(PropertyUserAgrmentType) })
  type: string;

  @Prop({ type: SchemaTypes.ObjectId, unique: false, ref: 'UserDocument' })
  user?: Types.ObjectId;

  @Prop({ type: String, required: false })
  homestayAddress?: string;

  @Prop({ type: String, required: false })
  propertyName?: string;
}

export const PropertyUserAgrementSchema = SchemaFactory.createForClass(
  PropertyUserAgrementDocument,
);
