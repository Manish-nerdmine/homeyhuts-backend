import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common';

@Schema({ timestamps: true, versionKey: false })
export class PropertyLikeDocument extends AbstractAdminDocument {
  @Prop({ type: SchemaTypes.ObjectId, unique: false, ref: 'UserDocument' })
  user: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, unique: false, ref: 'PropertyDocument' })
  propertyId: Types.ObjectId;

  @Prop({type: Boolean, unique: false})
  status: boolean
}

export const PropertyLikeSchema = SchemaFactory.createForClass(PropertyLikeDocument);
