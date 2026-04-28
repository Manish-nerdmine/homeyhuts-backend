import { Injectable, Logger } from '@nestjs/common';
import { AbstractRepository, AdminUserDocument } from '@app/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

import { GetUserProfileDto } from './dto/getUserProfile.dto';
import { GetAdminUserListDto } from './dto/getAdminUserList.dto';

@Injectable()
export class AdminUserRepository extends AbstractRepository<AdminUserDocument> {
  protected readonly logger = new Logger(AdminUserRepository.name);

  constructor(
    @InjectModel(AdminUserDocument.name)
    AdminUserModel: Model<AdminUserDocument>,
  ) {
    super(AdminUserModel);
  }

  async getAdminUserList(getAdminUserListDto: GetAdminUserListDto) {
    const { page, pageSize, sortId, sortBy, search } = getAdminUserListDto;

    let sort: any = { _id: -1 };
    let searchFilter = {};

    if (sortId) sort = { [sortId]: sortBy == 'asc' ? 1 : -1 };

    if (search) {
      searchFilter = {
        $or: [
          {
            $regexMatch: {
              input: '$user.firstName',
              regex: search || null,
              options: 'i',
            },
          },
          {
            $regexMatch: {
              input: '$user.lastName',
              regex: search || null,
              options: 'i',
            },
          },
          {
            $regexMatch: {
              input: '$user.email',
              regex: search || null,
              options: 'i',
            },
          },
          {
            $regexMatch: {
              input: '$user.phone',
              regex: search || null,
            },
          },
          {
            $regexMatch: {
              input: { $toString: '$employeeId' },
              regex: search || null,
            },
          },
          {
            $regexMatch: {
              input: {
                $concat: ['$user.firstName', ' ', '$user.lastName'],
              },
              regex: search,
              options: 'i',
            },
          },
        ],
      };
    }

    const adminUserList = await this.model.aggregate(
      [
        {
          $lookup: {
            from: 'userdocuments',
            localField: 'user',
            foreignField: '_id',
            as: 'user',
            pipeline: [
              {
                $lookup: {
                  from: 'usersubtypedocuments',
                  localField: 'userSubType',
                  foreignField: '_id',
                  as: 'userSubType',
                },
              },
              {
                $unwind: {
                  path: '$userSubType',
                },
              },
            ],
          },
        },
        {
          $unwind: {
            path: '$user',
            preserveNullAndEmptyArrays: true,
          },
        },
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
                  employeeId: 1,
                  firstName: '$user.firstName',
                  middleName: '$user.middleName',
                  lastName: '$user.lastName',
                  roleName: '$user.userSubType.name',
                  userId: '$user._id',
                  accountId: '$user.accountId',
                  email: '$user.email',
                  phone: '$user.phone',
                  adminUserId: '$_id',
                  _id: 0,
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
      data: adminUserList?.[0]?.records,
      totalCount: adminUserList?.[0]?.total,
      totalPage: +Math.floor((adminUserList?.[0]?.total - 1) / pageSize) + 1 || 0,
      pageSize: +pageSize,
    };
  }

  async getAdminList() {
    const adminUserList = await this.model.aggregate(
      [
        {
          $lookup: {
            from: 'userdocuments',
            localField: 'user',
            foreignField: '_id',
            as: 'user',
            pipeline: [
              {
                $lookup: {
                  from: 'usersubtypedocuments',
                  localField: 'userSubType',
                  foreignField: '_id',
                  as: 'userSubType',
                },
              },
              {
                $unwind: {
                  path: '$userSubType',
                },
              },
            ],
          },
        },
        {
          $match: {
            'user.isAdmin': true,
          },
        },
        {
          $unwind: {
            path: '$user',
            preserveNullAndEmptyArrays: true,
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
                  employeeId: 1,
                  firstName: '$user.firstName',
                  middleName: '$user.middleName',
                  lastName: '$user.lastName',
                  roleName: '$user.userSubType.name',
                  userId: '$user._id',
                  accountId: '$user.accountId',
                  email: '$user.email',
                  phone: '$user.phone',
                  adminUserId: '$_id',
                  _id: 0,
                },
              },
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
      data: adminUserList?.[0]?.records,
    };
  }

  async getAdminUserDetailById(getUserProfileDto: GetUserProfileDto) {
    return await this.model
      .findById(
        getUserProfileDto._id,
        {
          _id: 1,
          status: 1,
          employeeId: 1,
          createdAt: 1,
          updatedAt: 1,
        },
        { lean: true },
      )
      .populate({
        path: 'user',
        select: {
          _id: 1,
          firstName: 1,
          middleName: 1,
          lastName: 1,
          status: 1,
          accountId: 1,
          email: 1,
          phone: 1,
          userSubType: 1,
          preferredName: 1,
        },
      })
      .exec();
  }

  async getAdminDetailsByUserId(userId: Types.ObjectId) {
    return this.model.findOne({
      user: userId,
    });
  }
}
