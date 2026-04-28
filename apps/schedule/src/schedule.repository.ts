import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AbstractRepository, CronJobsInstanceDocument } from '@app/common';

@Injectable()
export class CronJobInstanceRepository extends AbstractRepository<CronJobsInstanceDocument> {
  protected readonly logger = new Logger(CronJobsInstanceDocument.name);

  constructor(
    @InjectModel(CronJobsInstanceDocument.name)
    cronJobInstanceModel: Model<CronJobsInstanceDocument>,
  ) {
    super(cronJobInstanceModel);
  }

  async addCronJobs(data: any) {
    return await this.model.create({
      jobName: data.jobName,
      jobstatus: data.jobstatus,
      meta_data: data.meta_data,
      scheduleAt: data.scheduleAt
    });
  }
  async updateJobStatus(data: any) {
    return await this.model.findOneAndUpdate(
      { _id: data._id },
      {
        $set: {
          jobstatus: data.jobstatus,
        },
      },
      {
        new: true,
      },
    );
  }
}
