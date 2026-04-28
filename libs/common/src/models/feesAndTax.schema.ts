import mongoose, { SchemaTypes, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common';
import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';

export type FeesAndTaxDocumentType = FeesAndTaxDocument & Document;

@Schema({ timestamps: true, versionKey: false })
export class FeesAndTaxDocument extends AbstractAdminDocument {
  @Prop({ type: Number, maxlength: 3 })
  serviceFeesPercentage: number;

  @Prop({
    type: SchemaTypes.Decimal128,
    required: true,
    set: (v) => mongoose.Types.Decimal128.fromString(v.toFixed(2)),
  })
  amount: Types.Decimal128;

  @Prop({ type: Number, required: true, maxlength: 3 })
  lesserGst: number;

  @Prop({ type: Number, required: true, maxlength: 3 })
  greaterGst: number;
}

export const FeesAndTaxSchema = SchemaFactory.createForClass(FeesAndTaxDocument);
