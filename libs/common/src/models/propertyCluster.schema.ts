import { Document } from 'mongoose';
import { Model, Types } from 'mongoose';
import { AutoIncrementID } from '@typegoose/auto-increment';
import { AbstractAdminDocument } from '@app/common/database';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false })
class Properties {
  @Prop({ type: Types.ObjectId, required: true })
  hhPropertyId: Types.ObjectId;

  @Prop({ type: Boolean, required: true })
  isParent: boolean;
}

const PropertiesSchema = SchemaFactory.createForClass(Properties);

@Schema({ timestamps: true, versionKey: false })
export class PropertyCluster extends AbstractAdminDocument {
  @Prop({ type: Number, unique: true })
  clusterId?: number;

  @Prop({ type: String, required: true })
  clusterName: string;

  // @Prop({ type: String, required: false })
  // parentNextpaxPropertyId?: string;

  @Prop({ type: Types.ObjectId, required: true })
  parentHHPropertyId: Types.ObjectId;

  @Prop({ type: [PropertiesSchema], required: true })
  propertyIds: Properties[];
}
export const PropertyClusterSchema = SchemaFactory.createForClass(PropertyCluster);

export type PropertyClusterSchemaType = PropertyCluster & Document;

export interface PropertyClusterModel extends Model<PropertyCluster> {
  getActive(): Promise<PropertyCluster[]>;
}

PropertyClusterSchema.plugin(AutoIncrementID, {
  field: 'clusterId',
  startAt: 100,
});

PropertyClusterSchema.statics.getActive = async function (): Promise<PropertyCluster[]> {
  return this.find({ status: true, deleted: false });
};
