import { Module } from '@nestjs/common';
import { DatabaseModule } from '@app/common';
import {
  ChatBotUserQueriesDocument,
  ChatBotUserQueriesSchema,
} from '@app/common/models/chatBotUserQueries.schema';
import { ChatBotUserQueriesService } from './chatBotUserQueries.service';
import { ChatBotUserQueriesRepository } from './chatBotUserQueries.repository';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      { name: ChatBotUserQueriesDocument.name, schema: ChatBotUserQueriesSchema },
    ]),
  ],
  providers: [ChatBotUserQueriesService, ChatBotUserQueriesRepository],
  exports: [ChatBotUserQueriesService, ChatBotUserQueriesRepository],
})
export class ChatBotUserQueriesModule {}
