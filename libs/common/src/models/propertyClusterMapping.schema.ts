import { Document } from 'mongoose';
import { Model, SchemaTypes, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common/database';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false })
class Properties {
  // @Prop({ type: Types.ObjectId, required: false, ref: 'NextPaxPropertyMapping' })
  // nextpaxPropertyId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: true })
  hhPropertyId: Types.ObjectId;
}

const PropertiesSchema = SchemaFactory.createForClass(Properties);

@Schema({ timestamps: true, versionKey: false })
export class PropertyClusterMapping extends AbstractAdminDocument {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'propertyCluster' })
  clusterId: Types.ObjectId;

  @Prop({ type: String, required: true })
  mappingName: string;

  @Prop({ type: Boolean, default: true })
  syncAvailability?: boolean;

  @Prop({ type: Boolean, default: false })
  syncRate?: boolean;

  @Prop({ type: PropertiesSchema, required: true })
  triggerProperty: Properties;

  @Prop({ type: [PropertiesSchema], required: true })
  affectProperty: Properties[];
}

export const PropertyClusterMappingSchema = SchemaFactory.createForClass(PropertyClusterMapping);

export type PropertyClusterMappingSchemaType = PropertyClusterMapping & Document;

export interface PropertyClusterMappingModel extends Model<PropertyClusterMapping> {
  getActive(): Promise<PropertyClusterMapping[]>;
}

PropertyClusterMappingSchema.statics.getActive = async function (): Promise<
  PropertyClusterMapping[]
> {
  return this.find({ status: true, deleted: false });
};
