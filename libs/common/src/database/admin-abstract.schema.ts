import { Prop, Schema } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';

import { AbstractDocument } from './abstract.schema';

@Schema()
export class AbstractAdminDocument extends AbstractDocument {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'UserDocument' })
  createdBy?: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'UserDocument' })
  updatedBy?: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'UserDocument' })
  deletedBy?: Types.ObjectId;
}
