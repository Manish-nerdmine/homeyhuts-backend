import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes } from 'mongoose';
import { AbstractDocument } from '@app/common';

@Schema({ timestamps: true, versionKey: false })
export class PasscodeDocument extends AbstractDocument {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'UserDocument', required: true })
  user: string;

  @Prop()
  passcode: string;
}

export const PasscodeSchema = SchemaFactory.createForClass(PasscodeDocument);
PasscodeSchema.index({ createdAt: 1 }, { expireAfterSeconds: 864000 });
