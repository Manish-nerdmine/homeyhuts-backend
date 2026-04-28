import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument } from '@app/common';


@Schema({ timestamps: true, versionKey: false })
export class OTAMasterDocument extends AbstractAdminDocument {
  @Prop({ type: String, required: true, maxLength: 100 })
  name: string;

  @Prop({ type: String, required: true, unique: true, maxLength: 100 })
  code: string;

  @Prop({ type: String, maxLength: 255 })
  description: string;

}

export const OTAMasterSchema = SchemaFactory.createForClass(OTAMasterDocument);
