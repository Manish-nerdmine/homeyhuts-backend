import {
  AbstractRepository,
  NOTIFICATIONS_SERVICE,
  UserDocument,
  VerificationStatusType,
  travelAgentRoleId,
} from '@app/common';
import { ObjectId } from 'mongodb';
import { Model, Types } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { ClientProxy } from '@nestjs/microservices';
import { UserFileType } from '@app/common/models/userFiles.schema';
import { Inject, Injectable, Logger } from '@nestjs/common';

import { UserFilesService } from '../userFiles/userFiles.service';
import { UserPhoneNumberDto } from './dto/userPhoneUpdate.dto';
import { UpdateAdminUserDetailDto } from '../adminUser/dto/updateAdminUserDetail.dto';
import { UserEmailUpdateDto } from './dto/userEmailUpdate.dto';

import {
  GetUserListDto,
  GetUserByIdDto,
  GetUserVerificationListDto,
  UpdateUserStatusDto,
  UpdateUserProfileDetailDto,
  UpdateUserVerifiedDto,
  UpdateUserRoleDto,
  VerifyEmailAndPhone,
} from './dto';
import { Cache, CACHE_MANAGER } from '@nestjs/cache-manager';

@Injectable()
export class UsersRepository extends AbstractRepository<UserDocument> {
  protected readonly logger = new Logger(UsersRepository.name);

  constructor(
    @InjectModel(UserDocument.name)
    UserModel: Model<UserDocument>,
    private readonly userFilesService: UserFilesService,
    @Inject(NOTIFICATIONS_SERVICE) private readonly notificationService: ClientProxy,
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
  ) {
    super(UserModel);
  }

  private isTransientCacheError(error: unknown): boolean {
    const message = error instanceof Error ? error.message : String(error);
    return /LOADING|ECONNRESET|ETIMEDOUT|EAI_AGAIN|Connection is closed|NR_CLOSED/i.test(message);
  }

  private async deleteUserCacheSafely(userKey: string, context: string) {
    try {
      await this.cacheManager.del(`USER:${userKey}`);
    } catch (error) {
      if (this.isTransientCacheError(error)) {
        const message = error instanceof Error ? error.message : String(error);
        this.logger.warn(
          `Skipping cache invalidation in ${context} for USER:${userKey}. Reason: ${message}`,
        );
        return;
      }

      throw error;
    }
  }

  async getUserProfileList(getUserListDto: GetUserListDto) {
    const { page, pageSize, sortId, sortBy, search, userSubType } = getUserListDto;
    const findCondition: any = {
      $and: [{ isAdmin: false }, { isSuperAdmin: false }],
    };

    if (search) {
      const searchRegex = new RegExp(search, 'i');
      findCondition.$or = [
        {
          formattedAccountId: {
            $regex: search || '',
            $options: 'i',
          },
        },
        {
          firstName: {
            $regex: searchRegex,
          },
        },
        {
          lastName: {
            $regex: searchRegex,
          },
        },
        {
          email: {
            $regex: search || '',
            $options: 'i',
          },
        },
        {
          phone: {
            $regex: search || '',
            $options: 'i',
          },
        },
        {
          accountId: parseInt(search) || '',
        },
        {
          $expr: {
            $regexMatch: {
              input: { $concat: ['$firstName', ' ', '$lastName'] },
              regex: searchRegex,
            },
          },
        },
      ];
    }

    if (userSubType) {
      findCondition.$and.push({ userSubType: userSubType });
    }

    const sort = {};
    if (sortId) sort[sortId] = sortBy;

    if (sortId) {
      sort[sortId] = sortBy;
    } else {
      sort['createdAt'] = -1;
    }

    const totalCount = await this.model.countDocuments(findCondition).exec();
    const pageTotal = Math.floor((totalCount - 1) / pageSize) + 1;
    const skipCondition = (page - 1) * pageSize;

    const getUserProfile = await this.model
      .find(findCondition)
      .collation({ locale: 'en', numericOrdering: true })
      .populate([
        'userType',
        {
          path: 'userSubType',
          populate: [
            {
              path: 'permissions.permissionType',
            },
            {
              path: 'permissions.permissions',
            },
          ],
        },
      ])
      .skip(skipCondition)
      .limit(pageSize)
      .sort(sort)
      .exec();

    return {
      data: getUserProfile,
      totalCount: totalCount,
      totalPage: +pageTotal,
      PageSize: pageSize,
    };
  }

  async getUserProfileById(getUserByIdDto: GetUserByIdDto) {
    const userProfileImage = await this.userFilesService.getProfileImage(
      getUserByIdDto._id,
      UserFileType.PROFILE,
    );

    const getUsersById = await this.model
      .findById(getUserByIdDto, {}, { lean: true })
      .populate(['userType', 'userSubType']);

    return {
      ...getUsersById,
      fullName: getUsersById?.middleName
        ? `${getUsersById?.firstName} ${getUsersById?.middleName} ${getUsersById?.lastName}`
        : `${getUsersById?.firstName} ${getUsersById?.lastName}`,
      fileUrl: userProfileImage?.fileUrl ? userProfileImage?.fileUrl : null,
    };
  }

  async getUserWithCondition(condition) {
    const user = this.model
      .findOne(condition)
      .select('+password')
      .populate([
        'userType',
        {
          path: 'userSubType',
          populate: [
            {
              path: 'permissions.permissionType',
            },
            {
              path: 'permissions.permissions',
            },
          ],
        },
      ]);

    return user;
  }

  async updateUserProfile(
    _id: Types.ObjectId,
    updateUserProfileDetailDto: UpdateUserProfileDetailDto,
  ) {
    const updateFields: any = {
      firstName: updateUserProfileDetailDto?.firstName,
      middleName: updateUserProfileDetailDto?.middleName,
      lastName: updateUserProfileDetailDto?.lastName,
      countryCode: updateUserProfileDetailDto?.countryCode,
      phone: updateUserProfileDetailDto?.phone,
      email: updateUserProfileDetailDto?.email,
      dateOfBirth: updateUserProfileDetailDto?.dateOfBirth,
      profession: updateUserProfileDetailDto?.profession,
      hobbies: updateUserProfileDetailDto?.hobbies,
      pets: updateUserProfileDetailDto?.pets,
      school: updateUserProfileDetailDto?.school,
      language: updateUserProfileDetailDto?.language,
      description: updateUserProfileDetailDto?.description,
      preferredName: updateUserProfileDetailDto?.preferredName,
      'address.addressOne': updateUserProfileDetailDto?.addressOne,
      'address.addressTwo': updateUserProfileDetailDto?.addressTwo,
      'address.country': updateUserProfileDetailDto?.country,
      'address.state': updateUserProfileDetailDto?.state,
      'address.city': updateUserProfileDetailDto?.city,
      'address.pincode': updateUserProfileDetailDto?.pincode,
    };

    const updateUserProfile = await this.model
      .findByIdAndUpdate(_id, updateFields, { new: true })
      .exec();

    if (updateUserProfile) {
      const userKey = _id.toString();
      await this.deleteUserCacheSafely(userKey, 'updateUserProfile');
    }

    return updateUserProfile;
  }

  async updateEmailAndPhoneStatus(verifyEmailAndPhone: VerifyEmailAndPhone) {
    const updateEmailPhoneStatus = await this.model.findByIdAndUpdate(
      { _id: verifyEmailAndPhone?._id },
      {
        $set: {
          isEmailVerified: verifyEmailAndPhone?.isEmailVerified,
          isPhoneVerified: verifyEmailAndPhone?.isPhoneVerified,
        },
      },
      { new: true },
    );

    if (updateEmailPhoneStatus) {
      const userKey = verifyEmailAndPhone?._id.toString();
      await this.deleteUserCacheSafely(userKey, 'updateEmailAndPhoneStatus');
    }

    return updateEmailPhoneStatus;
  }

  async updateUserStatus(
    _id: Types.ObjectId,
    updateUserStatusDto: UpdateUserStatusDto,
    isDeactivatedBy: Types.ObjectId,
  ) {
    const { status, deactivateReason } = updateUserStatusDto;
    const updateUserStatus = await this.model
      .findByIdAndUpdate(
        _id,
        {
          $set: { status, deactivateReason, isDeactivatedAt: new Date(), isDeactivatedBy },
        },
        { new: true },
      )
      .exec();

    if (updateUserStatus) {
      const userKey = _id.toString();
      await this.deleteUserCacheSafely(userKey, 'updateUserStatus');
    }

    return updateUserStatus;
  }

  async updateUserReactivate(_id: Types.ObjectId) {
    const updateUserReactivateStatus = await this.model
      .findByIdAndUpdate(_id, {
        $set: {
          status: true,
          deactivateReason: null,
          isDeactivatedAt: null,
          isDeactivatedBy: null,
        },
      })
      .exec();

    if (updateUserReactivateStatus) {
      const userKey = _id.toString();
      await this.deleteUserCacheSafely(userKey, 'updateUserReactivate');
    }

    return updateUserReactivateStatus;
  }

  async updateUserVerified(_id, updateUserVerifiedDto: UpdateUserVerifiedDto) {
    const { verificationStatus } = updateUserVerifiedDto;
    const updateUserVerified = await this.model
      .findByIdAndUpdate(
        _id,
        {
          $set: { verificationStatus },
        },
        { new: true },
      )
      .exec();

    if (updateUserVerified) {
      const userKey = _id.toString();
      await this.deleteUserCacheSafely(userKey, 'updateUserVerified');
    }

    return updateUserVerified;
  }

  async updateUserAccountVerificationInfo(_id, updateUserAccountVerificationInfo) {
    const updateUserVerified = await this.model
      .findByIdAndUpdate(
        _id,
        {
          $set: updateUserAccountVerificationInfo,
        },
        { new: true },
      )
      .exec();

    if (updateUserVerified) {
      const userKey = _id.toString();
      await this.deleteUserCacheSafely(userKey, 'updateUserAccountVerificationInfo');
    }

    return updateUserVerified;
  }

  async getVerificationUserList(getUserVerificationListDto: GetUserVerificationListDto) {
    const { page, pageSize, sortId, sortBy, search } = getUserVerificationListDto;

    const findCondition = {
      $and: [
        {
          $or: [
            {
              firstName: {
                $regex: search || '',
                $options: 'i',
              },
            },
            {
              lastName: {
                $regex: search || '',
                $options: 'i',
              },
            },
            {
              email: {
                $regex: search || '',
                $options: 'i',
              },
            },
            {
              phone: {
                $regex: search || '',
                $options: 'i',
              },
            },
            {
              formattedAccountId: {
                $regex: search || '',
                $options: 'i',
              },
            },
          ],
        },
        { isAdmin: false },
        { isSuperAdmin: false },
        {
          verificationStatus: {
            $eq: VerificationStatusType?.SUBMITTED,
          },
        },
      ],
    };

    const sort = {};
    if (sortId) sort[sortId] = sortBy;

    const totalCount = await this.model.countDocuments(findCondition).exec();
    const pageTotal = Math.floor((totalCount - 1) / pageSize) + 1;
    const skipCondition = (page - 1) * pageSize;

    const userVerificationList = await this.model
      .find(findCondition)
      .collation({ locale: 'en', numericOrdering: true })
      .skip(skipCondition)
      .limit(pageSize)
      .sort(sort)
      .exec();

    return {
      data: userVerificationList,
      totalCount: totalCount,
      totalPage: +pageTotal,
      pageSize: pageSize,
    };
  }

  async updateAdminUserDetail(
    _id: Types.ObjectId,
    updateAdminUserDetailDto: UpdateAdminUserDetailDto,
  ) {
    const updateAdminUserDetail = await this.model
      .findOneAndUpdate(
        { _id: _id, isAdmin: true },
        { $set: { ...updateAdminUserDetailDto } },
        { new: true },
      )
      .exec();

    if (updateAdminUserDetail) {
      const userKey = _id.toString();
      await this.deleteUserCacheSafely(userKey, 'updateAdminUserDetail');
    }

    return updateAdminUserDetail;
  }

  async validEmail(email: string) {
    const userEmail = await this.model.findOne({ email: email });
    return userEmail;
  }

  async updateRoleType(updateRoleType: UpdateUserRoleDto) {
    const updateRole = await this.model
      .findByIdAndUpdate(
        { _id: updateRoleType._id },
        { $set: { userSubType: updateRoleType.userSubType, userType: updateRoleType.userType } },
        { new: true },
      )
      .exec();

    if (updateRole) {
      const userKey = updateRoleType?._id.toString();
      await this.deleteUserCacheSafely(userKey, 'updateRoleType');
    }

    return updateRole;
  }

  async updateUserCompanyId(userId, companyId) {
    const updateUserCompanyId = await this.model
      .findByIdAndUpdate(
        { _id: userId },
        {
          $set: {
            companyId: companyId,
          },
        },
        {
          new: true,
        },
      )
      .exec();

    if (updateUserCompanyId) {
      const userKey = userId.toString();
      await this.deleteUserCacheSafely(userKey, 'updateUserCompanyId');
    }

    return updateUserCompanyId;
  }

  async getUserListByIds(userIds) {
    const getUserList = await this.model.aggregate([
      {
        $match: {
          ...(typeof userIds === 'object'
            ? { _id: { $in: userIds.map((userId) => new ObjectId(userId)) } }
            : { _id: { $in: [new ObjectId(userIds)] } }),
        },
      },
      {
        $lookup: {
          from: 'userfilesdocuments',
          localField: '_id',
          foreignField: 'user',
          as: 'userFiles',
          pipeline: [
            {
              $match: {
                $and: [
                  {
                    type: UserFileType.PROFILE,
                    ...(typeof userIds === 'object'
                      ? { user: { $in: [userIds.map((userId) => new ObjectId(userId))] } }
                      : { user: { $in: [new ObjectId(userIds)] } }),
                  },
                ],
              },
            },
          ],
        },
      },
      {
        $unwind: {
          path: '$userFiles',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $facet: {
          records: [
            {
              $project: {
                firstName: '$firstName',
                middleName: '$middleName',
                preferredName: '$preferredName',
                lastName: '$lastName',
                createdAt: '$createdAt',
                description: '$description',
                email: '$email',
                phone: '$phone',
                countryCode: '$countryCode',
                IsUserVerified: {
                  $cond: {
                    if: { $eq: ['$verificationStatus', VerificationStatusType.VERIFIED] },
                    then: true,
                    else: false,
                  },
                },
                fileUrl: '$userFiles.fileUrl',
                _id: 1,
              },
            },
          ],
        },
      },
    ]);
    return getUserList;
  }

  async getHostAndOwner(userIds) {
    const getUserList = await this.model.aggregate([
      {
        $match: {
          ...(typeof userIds === 'object'
            ? { _id: { $in: userIds.map((userId) => new ObjectId(userId)) } }
            : { _id: { $in: [new ObjectId(userIds)] } }),
        },
      },
      {
        $lookup: {
          from: 'userbankdetailsdocuments',
          localField: '_id',
          foreignField: 'userId',
          as: 'bankDetails',
        },
      },
      {
        $unwind: {
          path: '$bankDetails',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $facet: {
          records: [
            {
              $project: {
                firstName: '$firstName',
                middleName: '$middleName',
                preferredName: '$preferredName',
                lastName: '$lastName',
                phone: '$phone',
                email: '$email',
                _id: 1,
                bankName: '$bankDetails.bankName',
                beneficiary: '$bankDetails.beneficiary',
                accountNumber: '$bankDetails.accountNumber',
                ifscCode: '$bankDetails.ifscCode',
                accountType: '$bankDetails.accountType',
              },
            },
          ],
        },
      },
    ]);
    return getUserList;
  }

  async updateVerifiedStatus(userId, status: any) {
    return await this.model.findByIdAndUpdate(
      { _id: userId },
      {
        isEmailVerified: status.isEmailVerified,
      },
      { new: true },
    );
  }

  async getUserRole(_id: Types.ObjectId) {
    return await this.model.findOne({ _id: _id }).select(['userType', 'userSubType']);
  }

  async userEmailUpdate(userEmailUpdate: UserEmailUpdateDto) {
    const updateUserEmail = await this.model.findByIdAndUpdate(
      { _id: userEmailUpdate?._id },
      { $set: { email: userEmailUpdate?.email, isEmailVerified: true } },
      { new: true },
    );

    if (updateUserEmail) {
      const userKey = userEmailUpdate?._id.toString();
      await this.deleteUserCacheSafely(userKey, 'userEmailUpdate');
    }

    return updateUserEmail;
  }

  async userPhoneUpdate(userPhoneNumber: UserPhoneNumberDto) {
    const updateUserPhone = await this.model.findByIdAndUpdate(
      { _id: userPhoneNumber?._id },
      {
        $set: {
          phone: userPhoneNumber?.phone,
          countryCode: userPhoneNumber?.countryCode,
          isPhoneVerified: true,
        },
      },
      { new: true },
    );

    if (updateUserPhone) {
      const userKey = userPhoneNumber?._id.toString();
      await this.deleteUserCacheSafely(userKey, 'userPhoneUpdate');
    }

    return updateUserPhone;
  }

  async updateUserData(_id: Types.ObjectId, data: Partial<UserDocument>) {
    const updateUserInfo = await this.model.updateOne({ _id: _id }, { $set: data }, { lean: true });

    if (updateUserInfo) {
      const userKey = _id.toString();
      await this.deleteUserCacheSafely(userKey, 'updateUserData');
    }

    return updateUserInfo;
  }

  async checkUserEmailExist(email: string) {
    return await this.model.exists({ email });
  }
  async checkUserPhoneExist(phone: string, countryCode: string) {
    return await this.model.exists({ phone, countryCode });
  }

  async checkEmailorPhone(data) {
    return await this.model.findOne(
      {
        $or: [{ email: data?.email }, { phone: data?.phone }],
      },
      { _id: 1, userType: 1, userSubType: 1 },
    ).populate([
      {
        path: 'userSubType',
      },
    ]);
  }

  async getUserDataForCache(_id: Types.ObjectId) {
    return await this.model
      .findById({ _id })
      .select('-password')
      .populate([
        'userType',
        {
          path: 'userSubType',
          populate: [
            {
              path: 'permissions.permissionType',
            },
            {
              path: 'permissions.permissions',
            },
          ],
        },
      ])
      .exec();
  }

  async getUserBasicDetails(userIds: Types.ObjectId[], lookupBankDetails: boolean = false) {
    const data = await this.aggregate([
      {
        $match: {
          _id: {
            $in: userIds?.map((el) => new ObjectId(el)),
          },
          status: true,
          deleted: false,
        },
      },
      ...(lookupBankDetails
        ? [
            {
              $lookup: {
                from: 'userbankdetailsdocuments',
                localField: '_id',
                foreignField: 'userId',
                as: 'userBankDetails',
                pipeline: [
                  {
                    $match: {
                      status: true,
                      deleted: false,
                    },
                  },
                  {
                    $project: {
                      accountNumber: 1,
                      ifscCode: 1,
                      beneficiary: 1,
                      bankName: 1,
                      accountType: 1,
                      gstNumber: 1,
                      panCard: 1,
                    },
                  },
                ],
              },
            },
            {
              $unwind: {
                path: '$userBankDetails',
                preserveNullAndEmptyArrays: true,
              },
            },
          ]
        : []),
      {
        $project: {
          _id: 1,
          firstName: 1,
          lastName: 1,
          email: 1,
          phone: 1,
          userBankDetails: 1,
        },
      },
    ]);

    return data;
  }

  async getUserGlobalSearch(search: string, limit: number = 5) {
    return await this.model
      .aggregate([
        {
          $match: {
            ...(search
              ? {
                  $or: [
                    {
                      $expr: {
                        $regexMatch: {
                          input: { $toString: '$accountId' },
                          regex: search,
                          options: 'i',
                        },
                      },
                    },
                    {
                      $expr: {
                        $regexMatch: {
                          input: { $concat: ['$firstName', ' ', '$lastName'] },
                          regex: search,
                          options: 'i',
                        },
                      },
                    },
                    {
                      $expr: {
                        $regexMatch: {
                          input: '$firstName',
                          regex: search,
                          options: 'i',
                        },
                      },
                    },
                    {
                      $expr: {
                        $regexMatch: {
                          input: '$lastName',
                          regex: search,
                          options: 'i',
                        },
                      },
                    },
                    {
                      $expr: {
                        $regexMatch: {
                          input: '$email',
                          regex: search,
                          options: 'i',
                        },
                      },
                    },
                    {
                      $expr: {
                        $regexMatch: {
                          input: '$phone',
                          regex: search,
                          options: 'i',
                        },
                      },
                    },
                    {
                      $expr: {
                        $regexMatch: {
                          input: { $concat: ['$countryCode', ' ', '$phone'] },
                          regex: search,
                          options: 'i',
                        },
                      },
                    },
                    ...(Types.ObjectId.isValid(search)
                      ? [
                          {
                            _id: new ObjectId(search),
                          },
                        ]
                      : []),
                  ],
                }
              : {}),
          },
        },
        {
          $limit: limit,
        },
        {
          $lookup: {
            from: 'usersubtypedocuments',
            localField: 'userSubType',
            foreignField: '_id',
            as: 'userSubType',
            pipeline: [
              {
                $project: {
                  name: 1,
                  code: 1,
                },
              },
            ],
          },
        },
        {
          $unwind: '$userSubType',
        },
        {
          $lookup: {
            from: 'usertypedocuments',
            localField: 'userType',
            foreignField: '_id',
            as: 'userType',
            pipeline: [
              {
                $project: {
                  name: 1,
                  code: 1,
                },
              },
            ],
          },
        },
        {
          $unwind: '$userType',
        },
        {
          $project: {
            firstName: 1,
            lastName: 1,
            email: 1,
            phone: 1,
            countryCode: 1,
            accountId: 1,
            userType: 1,
            userSubType: 1,
          },
        },
      ])
      .exec();
  }

  async getTravelAgentUsers(data: { page: number; pageSize: number }) {
    const { page, pageSize } = data;

    // Calculate skip value for pagination
    const skip = (page - 1) * pageSize;

    const result = await this.model.aggregate([
      {
        $match: {
          userSubType: new ObjectId(travelAgentRoleId?._id), // Travel Agent SubType ID
        },
      },
      {
        $facet: {
          paginatedResults: [
            { $skip: skip },
            { $limit: pageSize },
            {
              $project: {
                name: 1,
                email: 1,
                phone: 1,
                _id: 1,
                userSubType: 1,
              },
            },
          ],
          totalCount: [{ $count: 'count' }],
        },
      },
    ]);

    const users = result[0].paginatedResults || [];

    return {
      data: users,
    };
  }

  async getUserById(userId: Types.ObjectId) {
    return await this.model.findById(userId, {}, { lean: true }).populate(['userType', 'userSubType']);
  }
}
