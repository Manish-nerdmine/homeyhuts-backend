import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common';

@Schema({ timestamps: true, versionKey: false })
export class PropertyShareViewCountDocument extends AbstractAdminDocument {

  @Prop({ type: SchemaTypes.ObjectId, unique: false, ref: 'PropertyDocument' })
  propertyId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, unique: false, ref: 'UserDocument', required: false })
  userId?: Types.ObjectId;

  @Prop({ type: Object, required: false })
  meta_data?: object;
}

export const PropertyShareViewCountSchema = SchemaFactory.createForClass(PropertyShareViewCountDocument);
