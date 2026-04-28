import { Model, Types } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { AbstractRepository } from '@app/common';
import { Injectable, Logger } from '@nestjs/common';
import { ChatBotUserQueriesDocument } from '@app/common/models/chatBotUserQueries.schema';

@Injectable()
export class ChatBotUserQueriesRepository extends AbstractRepository<ChatBotUserQueriesDocument> {
  protected readonly logger = new Logger(ChatBotUserQueriesRepository.name);

  constructor(
    @InjectModel(ChatBotUserQueriesDocument.name)
    chatBotUserQueriesDocument: Model<ChatBotUserQueriesDocument>,
  ) {
    super(chatBotUserQueriesDocument);
  }

  async createUserQuery(user: Types.ObjectId, userQueries: Array<Object>) {
    return await this.model.create({
      user,
      userQueries,
    });
  }
}
