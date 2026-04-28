import { SchemaTypes, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common';
import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';

@Schema({ timestamps: true, versionKey: false })
export class PropertyOwnerUserDocument extends AbstractAdminDocument {
  @Prop({ type: SchemaTypes.ObjectId, unique: true, ref: 'UserDocument' })
  user: Types.ObjectId;
}

export const PropertyOwnerUserSchema = SchemaFactory.createForClass(PropertyOwnerUserDocument);
