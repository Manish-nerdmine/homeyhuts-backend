import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument } from '@app/common';
import { SchemaTypes, Types } from 'mongoose';

@Schema({ timestamps: true, versionKey: false })
export class CompanyDocument extends AbstractAdminDocument {
  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'UserDocument' })
  hostUserId: Types.ObjectId;
}

export const CompanySchema = SchemaFactory.createForClass(CompanyDocument);
