import { AbstractAdminDocument } from '@app/common';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ timestamps: true, versionKey: false })
export class LmsPromoCodeDocument extends AbstractAdminDocument {
  @Prop({ type: String, maxLength: 50, required: true })
  name: string;

  @Prop({ type: String, maxLength: 15, required: true, minlength: 3 })
  code: string;

  @Prop({ type: Number, required: true })
  discounts: number;

  @Prop({ type: String, required: true })
  startDate: Date;

  @Prop({ type: String, required: true })
  endDate: Date;
}
export const LmsPromoCodeSchema = SchemaFactory.createForClass(LmsPromoCodeDocument);
