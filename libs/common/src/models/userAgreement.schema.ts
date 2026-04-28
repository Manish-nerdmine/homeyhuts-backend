import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument } from '@app/common';

@Schema({ timestamps: true, versionKey: false })
export class UserAgreementDocument extends AbstractAdminDocument {
  @Prop({ type: String, maxLength: 100 })
  title: string;
  @Prop({ type: String, maxlength: 100, unique: true })
  code: string;

  @Prop({ type: String, maxLength: 10000 })
  content: string;
}

export const UserAgreementSchema = SchemaFactory.createForClass(UserAgreementDocument);
