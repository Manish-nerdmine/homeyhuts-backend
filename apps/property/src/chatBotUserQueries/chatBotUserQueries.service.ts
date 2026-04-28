import { ObjectId } from 'mongodb';
import { Injectable } from '@nestjs/common';
import { ChatBotUserQueriesRepository } from './chatBotUserQueries.repository';
import { CreateUserQueryDto } from './dto/createUserQueries.dto';
import { QueryFrom, QueryStatus } from '@app/common/models/chatBotUserQueries.schema';

@Injectable()
export class ChatBotUserQueriesService {
  constructor(private readonly chatBotUserQueriesRepository: ChatBotUserQueriesRepository) {}

  async createUserQuery(createUserQueryDto: CreateUserQueryDto) {
    const userQueryDto = {
      user: createUserQueryDto.user,
      userQueries: [
        {
          _id: new ObjectId(),
          propertyId: createUserQueryDto.propertyId,
          query: createUserQueryDto.query,
          assignedTo: createUserQueryDto.assignedTo,
          queryStatus: QueryStatus.UNASSIGNED,
          queryFrom: QueryFrom.ARYA,
          answer: null,
          resolvedBy: null,
          status: true,
          deleted: false,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
        },
      ],
    };

    const existingRecord = await this.chatBotUserQueriesRepository.findOne({
      user: createUserQueryDto.user,
      'userQueries.propertyId': createUserQueryDto.propertyId,
    });

    if (existingRecord) {
      await this.chatBotUserQueriesRepository.findOneAndUpdate(
        {
          user: createUserQueryDto.user,
          'userQueries.propertyId': createUserQueryDto.propertyId,
        },
        {
          $push: {
            userQueries: userQueryDto.userQueries[0],
          },
        },
      );
      return existingRecord;
    } else {
      const newRecord = await this.chatBotUserQueriesRepository.createUserQuery(
        userQueryDto.user,
        userQueryDto.userQueries,
      );
      return newRecord;
    }
  }
}
