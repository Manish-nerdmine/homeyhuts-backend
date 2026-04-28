import { AbstractAdminDocument } from '@app/common';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ timestamps: true, versionKey: false })
export class TripHighlightDocument extends AbstractAdminDocument {
  @Prop({ type: String, unique: true })
  code: string;

  @Prop({ type: String })
  name: string;
}

export const TripHighlightsSchema = SchemaFactory.createForClass(TripHighlightDocument);
