import { Model, Document } from 'mongoose';
import { AbstractAdminDocument } from '@app/common/database';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ timestamps: true, versionKey: false })
export class AgreementType extends AbstractAdminDocument {
  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: String, required: true, unique: true })
  code: string;

  @Prop({ type: String, default: '' })
  description: string;
}

export const AgreementTypeSchema = SchemaFactory.createForClass(AgreementType);

export type AgreementTypeSchemaType = AgreementType & Document;

export interface AgreementTypeModel extends Model<AgreementType> {
  getActive(): Promise<AgreementType[]>;
}

AgreementTypeSchema.statics.getActive = async function (): Promise<AgreementType[]> {
  return this.find({ status: true, deleted: false });
};
