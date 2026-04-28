import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { AbstractAdminDocument } from '@app/common';

export enum CronJobStatus {
  START = 'started',
  PENDING = 'pending',
  INPROGRESS = 'Inprogress',
  COMPLETED = 'completed',
}
@Schema({ timestamps: true, versionKey: false })
export class CronJobsInstanceDocument extends AbstractAdminDocument {
  @Prop({ type: String, required: true })
  jobName: string;

  @Prop({ type: String, enum: Object.values(CronJobStatus), default: 'pending' })
  jobstatus: string;

  @Prop({ type: Object })
  meta_data: object;

  @Prop({ type: Date, required: true })
  scheduleAt: Date;
}

export const CronjobInstanceSchema = SchemaFactory.createForClass(CronJobsInstanceDocument);