import { Injectable, Logger } from '@nestjs/common';
import { Model, Types } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { Inject } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { from, lastValueFrom } from 'rxjs';
import { AbstractRepository, HostUserDocument, UserSubTypeCode, HOST_IT_YOURSELF } from '@app/common';

import { GetHostUserListDto } from './dto/getHostUserList.dto';
import { AddBankDetailsDto } from './dto/addBankDto.dto';
import { PropertyOwnerListDto } from './dto/propertyOwnerList.dto';

@Injectable()
export class HostUserRepository extends AbstractRepository<HostUserDocument> {
  protected readonly logger = new Logger(HostUserRepository.name);

  constructor(
    @InjectModel(HostUserDocument.name)
    HostUserModel: Model<HostUserDocument>,
    @Inject(HOST_IT_YOURSELF)
    private readonly hostItYourselfService: ClientProxy,
  ) {
    super(HostUserModel);
  }

  //New Code
  async getHostUserList(getHostUserListDto: GetHostUserListDto) {
    try {
      const { page, pageSize, sortId, sortBy, search } = getHostUserListDto;
      let sort: any = { _id: -1 };
      let searchFilter = {};
      if (sortId) sort = { [sortId]: sortBy == 'asc' ? 1 : -1 };
      if (search) {
        const searchRegex = new RegExp(search, 'i');
        searchFilter = {
          $or: [
            { 'user.firstName': { $regex: searchRegex } },
            { 'user.lastName': { $regex: searchRegex } },
            { 'user.email': { $regex: searchRegex } },
            { 'user.phone': { $regex: searchRegex } },
            { 'user.accountId': parseInt(search) || '' },
            {
              $expr: {
                $regexMatch: {
                  input: { $concat: ['$user.firstName', ' ', '$user.lastName'] },
                  regex: searchRegex,
                },
              },
            },
          ],
        };
      }
      const hostUserList = await this.model.aggregate(
        [
          {
            $lookup: {
              from: 'userdocuments',
              localField: 'user',
              foreignField: '_id',
              as: 'user',
            },
          },
          {
            $unwind: {
              path: '$user',
              preserveNullAndEmptyArrays: true,
            },
          },
          {
            $lookup: {
              from: 'usertypedocuments',
              localField: 'user.userType',
              foreignField: '_id',
              as: 'userType',
            },
          },
          {
            $unwind: {
              path: '$userType',
              preserveNullAndEmptyArrays: true,
            },
          },
          {
            $lookup: {
              from: 'usersubtypedocuments',
              localField: 'user.userSubType',
              foreignField: '_id',
              as: 'userSubType',
            },
          },
          {
            $unwind: {
              path: '$userSubType',
              preserveNullAndEmptyArrays: true,
            },
          },

          {
            $match: {
              $and: [
                searchFilter,
                //{ status: true },
                { 'userType.code': { $in: ['host', 'propertyOwner'] } },
                { 'userSubType.code': { $in: [UserSubTypeCode.HHHOST, UserSubTypeCode.PROPERTY_OWNER] } },
              ],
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
                { $sort: { 'user.createdAt': -1 } },
                {
                  $project: {
                    accountId: '$user.accountId',
                    firstName: '$user.firstName',
                    middleName: '$user.middleName',
                    email: '$user.email',
                    phone: '$user.phone',
                    lastName: '$user.lastName',
                    userId: '$user._id',
                    companyId: '$user.companyId',
                    countryCode: '$user.countryCode',
                    userVerificationStatus: '$user.verificationStatus',
                    createdAt: '$user.createdAt',
                    planType: 1,
                    _id: 1,
                  },
                },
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
      const data = {
        userId: hostUserList?.[0]?.records.map(host => host.userId),
        hostId: hostUserList?.[0]?.records.map(host => host._id),
      }
      let hostItYourself;
      try {
        hostItYourself = await lastValueFrom(this.hostItYourselfService.send('check-user-have-channel-manager-plan-type', data));
      } catch (error) {
        console.log("Error", error);
      }

      // Map the hostItYourself data with hostUserList records
      const mappedData = hostUserList?.[0]?.records.map(host => {
        const hostItData = hostItYourself?.data?.find(item => item.userId.toString() === host.userId.toString());
        return {
          ...host,
          isChannelManagerActive: hostItData?.isChannelManagerActive || false
        };
      });

      return {
        data: mappedData,
        totalCount: hostUserList?.[0]?.total,
        totalPage: +Math.floor((hostUserList?.[0]?.total - 1) / pageSize) + 1 || 0,
        pageSize: +pageSize,
      };
    } catch (error) {
      console.log("Error", error);
      // throw new BadRequestException(error.message);
    }
  }

  async addHostBankDetail(addBankDetailsDto: AddBankDetailsDto, user: Types.ObjectId) {
    return await this.model.findByIdAndUpdate(
      { _id: user },
      {
        $set: {
          bankDetails: {
            bankName: addBankDetailsDto.bankName,
            beneficiary: addBankDetailsDto.beneficiary,
            accountNumber: addBankDetailsDto.accountNumber,
            confirmAccountNumber: addBankDetailsDto.confirmAccountNumber,
            accountType: addBankDetailsDto.accountType,
            ifscCode: addBankDetailsDto.ifscCode,
            gstNumber: addBankDetailsDto.gstNumber,
            panCard: addBankDetailsDto.panCard,
            upiId: addBankDetailsDto?.upiId
          },
        },
      },
      { new: true },
    );
  }

  async updateHostUser(_id: Types.ObjectId, data: Partial<HostUserDocument>) {
    return await this.model.updateOne({ user: _id }, { $set: data }, { lean: true });
  }

  async getHostandPropertyOwnerList(propertyOwnerListDto: PropertyOwnerListDto) {
    const { search, page, pageSize } = propertyOwnerListDto;
    let searchFilter = {};
    if (search) {
      const searchRegex = new RegExp(search, 'i');
      searchFilter = {
        $or: [
          { 'userDetails.firstName': { $regex: searchRegex } },
          { 'userDetails.lastName': { $regex: searchRegex } },
          { 'userDetails.email': { $regex: searchRegex } },
          { 'userDetails.phone': { $regex: searchRegex } },
          { 'userDetails.accountId': parseInt(search) || '' },
          {
            $expr: {
              $regexMatch: {
                input: { $concat: ['$userDetails.firstName', ' ', '$userDetails.lastName'] },
                regex: searchRegex,
              },
            },
          },
        ],
      };
    }

    const pipeline = [
      {
        $lookup: {
          from: 'userdocuments',
          localField: 'user',
          foreignField: '_id',
          as: 'userDetails',
        },
      },
      {
        $unwind: '$userDetails', // Flatten the userDetails array
      },
      {
        $match: {
          $and: [searchFilter],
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
                _id: '$userDetails._id',
                status: '$userDetails.status',
                firstName: '$userDetails.firstName',
                lastName: '$userDetails.lastName',
                accountId: '$userDetails.accountId',
                email: '$userDetails.email',
                phone: '$userDetails.phone',
                countryCode: '$userDetails.countryCode',
              },
            },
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
    ];

    const hostAndPropertyOwnerList: any = await this.model.aggregate(pipeline).exec();
    return {
      data: hostAndPropertyOwnerList?.[0]?.records,
      totalCount: hostAndPropertyOwnerList?.[0]?.total,
      totalPage: +Math.floor((hostAndPropertyOwnerList?.[0]?.total - 1) / pageSize) + 1 || 0,
      pageSize: +pageSize,
    };
  }

  async getUserWithHostDetails(_id: Types.ObjectId) {
    return await this.model.aggregate([
      {
        $match: {
          user: _id,
        },
      },
      {
        $lookup: {
          from: 'userdocuments',
          localField: 'user',
          foreignField: '_id',
          as: 'userDetails',
        },
      },
      {
        $unwind: '$userDetails', // Flatten the userDetails array
      },
      {
        $project: {
          _id: '$userDetails._id',
          status: '$userDetails.status',
          firstName: '$userDetails.firstName',
          lastName: '$userDetails.lastName',
          accountId: '$userDetails.accountId',
          email: '$userDetails.email',
          phone: '$userDetails.phone',
          countryCode: '$userDetails.countryCode',
        },
      },
    ]).exec();

  }


  async getUserWithHostId(hostId: Types.ObjectId) {
    console.log("hostUser", hostId);
    // Convert to ObjectId if string (microservice serialization converts to string)
    const hostObjectId = typeof hostId === 'string' ? new Types.ObjectId(hostId) : hostId;

    return await this.model.aggregate([
      {
        $match: {
          _id: hostObjectId,
        },
      },
      {
        $lookup: {
          from: 'userdocuments',
          localField: 'user',
          foreignField: '_id',
          as: 'userDetails',
        },
      },
      {
        $unwind: '$userDetails', // Flatten the userDetails array
      },
      {
        $project: {
          _id: '$userDetails._id',
          status: '$userDetails.status',
          firstName: '$userDetails.firstName',
          lastName: '$userDetails.lastName',
          fullName: { $concat: ['$userDetails.firstName', ' ', '$userDetails.lastName'] },
          accountId: '$userDetails.accountId',
          email: '$userDetails.email',
          phone: '$userDetails.phone',
          mobile: '$userDetails.phone',
          countryCode: '$userDetails.countryCode',
        },
      },
    ]).exec();

  }

  async getUserBank(_id: Types.ObjectId) {
    return await this.model.findOne({ _id: _id }).populate('user');

  }
  
}
