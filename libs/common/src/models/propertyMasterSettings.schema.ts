import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument, AbstractDocument } from '@app/common';

export type PropertyMasterSettingsDocumentType = PropertyMasterSettingsDocument & Document;

@Schema({ timestamps: true, versionKey: false })
export class PropertyMasterSettingsDocument extends AbstractAdminDocument {
  @Prop({ type: String, required: true, maxLength: 100 })
  name: string;

  @Prop({ type: String, required: true, unique: true })
  code: string;

  @Prop({ type: String, required: true, maxlength: 250 })
  description: string;

  @Prop({ type: Array })
  options?: string;

  @Prop({ type: [Object], required: false })
  policyType?: CancellationTypeDocument[];
}

@Schema({ _id: false })
export class Percentage {
  @Prop({ type: String })
  type: string;

  @Prop({ type: Array, required: false })
  range?: number;

  @Prop({ type: Number })
  refundPercentage: number;
}
export class CancellationTypeDocument extends AbstractDocument {
  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: String })
  code: string;

  @Prop({ type: String })
  description: string;

  @Prop({ type: [Object] })
  policyCondition: CancellationCalculationDocument[];
}

@Schema({ timestamps: true, versionKey: false })
export class CancellationCalculationDocument extends AbstractDocument {
  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: String })
  code: string;

  @Prop({ type: String })
  description: string;

  @Prop({ type: String, enum: ['month', 'day', 'hour'] })
  dateType: string;

  @Prop({
    type: String,
    enum: [
      'greaterThan',
      'lessThan',
      'greaterThanOrEqual',
      'lesserThanOrEqual',
      'equal',
      'inBetween',
    ],
  })
  comparisonType: string;

  @Prop({ type: Number })
  startValue: number;

  @Prop({ type: Number, required: false })
  endValue?: number;

  @Prop({ type: [Object] })
  percentage: Percentage[];
}

export const PropertyMastersSettingsSchema = SchemaFactory.createForClass(
  PropertyMasterSettingsDocument,
);
