import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common';

@Schema({ timestamps: true, versionKey: false })
export class UserAcceptedAgreementDocument extends AbstractAdminDocument {
  @Prop({ type: Boolean, default: false })
  isAgreed?: boolean;

  @Prop({ type: SchemaTypes.ObjectId, unique: true, ref: 'UserAgreementDocument' })
  userAgreementId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, unique: true, ref: 'UserDocument' })
  userId: Types.ObjectId;
}

export const UserAcceptedAgreementSchema = SchemaFactory.createForClass(
  UserAcceptedAgreementDocument,
);
