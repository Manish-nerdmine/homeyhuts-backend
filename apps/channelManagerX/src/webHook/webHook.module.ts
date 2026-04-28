import { Module } from '@nestjs/common';

import { WebHookService } from './webHook.service';
import { WebHookController } from './webHook.controller';
import { ChannelManagerService } from '../channelManager.service';
import { CommonModule } from '@app/common';
import { ChannexSDKService } from '../channelManagerXSDK.service';
// Queue logic removed - using direct SDK calls
// import { ChannexQueueModule } from '../channexQueue/channexQueue.module';
// import { ChannexQueueWorker } from '../channexQueue/channexQueue.worker';

@Module({
  imports: [CommonModule],
  controllers: [WebHookController],

  providers: [WebHookService, ChannelManagerService, ChannexSDKService],
  exports: [WebHookService, ChannelManagerService, ChannexSDKService],
})
export class WebHookModule { }

