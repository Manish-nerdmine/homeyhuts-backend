// import { Model } from 'mongoose';
// import { InjectModel } from '@nestjs/mongoose';
// import { AbstractRepository } from '@app/common';
// import { Injectable, Logger } from '@nestjs/common';
// import { ChannexQueue, channexQueueDocumentType } from '@app/common/models/channelManagerX';

// @Injectable()
// export class ChannexQueueRespository extends AbstractRepository<channexQueueDocumentType> {
//   protected readonly logger = new Logger(ChannexQueue.name);

//   constructor(
//     @InjectModel(ChannexQueue.name)
//     channexQueueModel: Model<channexQueueDocumentType>,
//   ) {
//     super(channexQueueModel);
//   }

//   async queueAvailabilityRequest(payload: any) {
//     return await this.model.create({ payload, status: 'pending' });
//   }
//   async getNextPendingJob(): Promise<ChannexQueue | null> {
//     return await this.model.findOneAndUpdate(
//       { status: 'pending' },
//       { status: 'processing' },
//       { sort: { createdAt: 1 }, new: true },
//     );
//   }
//   async markJobAsDone(id: string) {
//     return await this.model.findByIdAndUpdate(id, { status: 'done' });
//   }
//   async markJobAsFailed(id: string, errorMessage: string) {
//     return await this.model.findByIdAndUpdate(id, { status: 'failed', errorMessage });
//   }
// }
