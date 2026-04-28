import { CommonModule } from '@app/common';
import { Module } from '@nestjs/common';
import { ChannexQueueService } from './channexQueue.service';
import { ChannexQueueWorker } from './channexQueue.worker';
import { ChannexSDKService } from '../channelManagerXSDK.service';

@Module({
  imports: [CommonModule],
  providers: [ChannexQueueService, ChannexQueueWorker, ChannexSDKService],
  exports: [ChannexQueueService],
})
export class ChannexQueueModule {}
