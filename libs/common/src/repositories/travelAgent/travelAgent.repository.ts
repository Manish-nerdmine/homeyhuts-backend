import { Injectable } from '@nestjs/common';
import { TravelAgentDocumentModel } from '@app/common/models';
import { Types } from 'mongoose';
import {
  TravelAgentDto,
  GetTravelAgentVerificationDto,
  GetTravalAgentUserId,
  GetTravelAgentBookingDto,
} from 'apps/travelAgent/src/dto/common.dto';

@Injectable()
export class TravelAgentRepository {
  constructor(private readonly travelAgentDocumentModel: TravelAgentDocumentModel) {}

  async getActiveTA() {
    return await this.travelAgentDocumentModel.getActive();
  }

  async addTravelAgent(travelAgentDto: TravelAgentDto, userId: Types.ObjectId) {
    if (travelAgentDto?.travelAgentId) {
      return await this.travelAgentDocumentModel.findOneAndUpdate(
        { _id: travelAgentDto.travelAgentId },
        travelAgentDto,
      );
    }
    return await this.travelAgentDocumentModel.create({
      ...travelAgentDto,
      user: userId,
      agentStatus: 'PENDING',
    });
  }

  async getTravelAgentById(_id: Types.ObjectId) {
    return await this.travelAgentDocumentModel.findOne({ _id: _id });
  }

  async getTravelAgentByUserId(getTravalAgentUserId: GetTravalAgentUserId) {
    return await this.travelAgentDocumentModel.findOne({ user: getTravalAgentUserId?.userId });
  }

  async getTravalAgentVerificationDetails(
    getTravelAgentVerificationDto: GetTravelAgentVerificationDto,
  ) {
    try {
      const { page = 1, pageSize = 10, status, sortBy, sortId, search } = getTravelAgentVerificationDto;
  
      let sort: any = { _id: -1 };
      if (sortBy && sortId) {
        sort = {
          [sortBy]: parseInt(sortId)
        };
      }
  
      let searchFilter: any = {};
  
      if (search) {
        searchFilter.$or = [
          {
            city: {
              $regex: search,
              $options: 'i',
            },
          },
          { agentId: isNaN(parseInt(search)) ? 0 : parseInt(search) },
        ];
      }
  
      if (status) {
        searchFilter = {
          ...searchFilter,
          agentStatus: status,
        };
      }
  
      const travelAgentVerificationDetails = await this.travelAgentDocumentModel.aggregate([
        {
          $match: searchFilter
        },
        {
          $facet: {
            metaData: [{ $count: 'total' }],
            records: [
              {
                $project: {
                  _id: 1,
                  agentStatus: 1,
                  agentId: 1,
                  user: 1,
                  agencyName: 1,
                  city: 1,
                  createdAt: 1,
                },
              },
              { $sort: sort },
              { $skip: (page - 1) * pageSize },
              { $limit: +pageSize },
            ],
          },
        },
        {
          $project: {
            records: 1,
            total: {
              $ifNull: [{ $arrayElemAt: ['$metaData.total', 0] }, 0]
            }
          },
        },
      ], { collation: { locale: 'en_US', numericOrdering: true } });
  
      const result = travelAgentVerificationDetails[0];
      const total = result?.total || 0;
  
      return {
        data: result?.records || [],
        total,
        totalPage: Math.ceil(total / pageSize),
        pageSize: +pageSize,
      };
    } catch (error) {
      throw new Error(`Failed to fetch travel agent verification details: ${error.message}`);
    }
  }
  

  async getByTAGentId(agentId: number) {
    return await this.travelAgentDocumentModel.findOne({ agentId: agentId });
  }

  async updateTravelAgentStatus(_id: Types.ObjectId, status: string) {
    return await this.travelAgentDocumentModel.findOneAndUpdate(
      { user: _id },
      { agentStatus: status },
    );
  }

  async getTravalAgentBooking(getTravelAgentBookingDto: GetTravelAgentBookingDto) {
    const { page, pageSize, sortBy, sortId, search } = getTravelAgentBookingDto;
    let sort: any = { _id: -1 };
    let searchFilter = {};
    if (search) {
      searchFilter = {
        $or: [
          {
            $regexMatch: {
              input: '$city',
              regex: search || null,
            },
          },
          {
            $regexMatch: {
              input: '$agencyName',
              regex: search || null,
            },
          },
          {
            $regexMatch: {
              input: '$agentName',
              regex: search || null,
            },
          },
          { agentId: parseInt(search) || '' },
        ],
      };
    }

    const travelAgentBookingDetails = await this.travelAgentDocumentModel.aggregate(
      [
        {
          $match: {
            $expr: searchFilter,
          },
        },
        {
          $facet: {
            metaData: [
              {
                $count: 'total',
              },
            ],
            records: [
              {
                $project: {
                  _id: 1,
                  agentName: 1,
                  agentId: 1,
                  user: 1,
                  agencyName: 1,
                  city: 1,
                  createdAt: 1,
                },
              },
              { $sort: sort },
              { $skip: (page - 1) * pageSize },
              { $limit: +pageSize },
            ],
          },
        },
        {
          $project: {
            records: 1,
            total: {
              $let: {
                vars: {
                  totalObj: {
                    $arrayElemAt: ['$metaData', 0],
                  },
                },
                in: '$$totalObj.total',
              },
            },
          },
        },
      ],
      { collation: { locale: 'en_US', numericOrdering: true } },
    );

    return {
      data: travelAgentBookingDetails?.[0]?.records,
      total: travelAgentBookingDetails?.[0]?.total || 0,
      totalPage: +Math.floor((travelAgentBookingDetails?.[0]?.total - 1) / pageSize) + 1 || 0,
      pageSize: +pageSize,
    };
  }
}
