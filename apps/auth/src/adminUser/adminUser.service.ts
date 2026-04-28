import {
  Injectable,
  UnprocessableEntityException,
  Inject,
  BadRequestException,
  forwardRef,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { ConfigService } from '@nestjs/config';

import { ClientProxy } from '@nestjs/microservices';

import { GetUserProfileDto } from './dto/getUserProfile.dto';
import { GetAdminUserListDto } from './dto/getAdminUserList.dto';
import { PasscodeService } from '../passcode/passcode.service';
import { UpdateUserStatusDto } from '../users/dto';
import { CompanyService } from '../company/company.service';
import { AdminUserRepository } from './adminUser.repository';
import { CACHE_MANAGER, Cache } from '@nestjs/cache-manager';
import { UsersService } from '../users/users.service';
import { UpdateAdminUserDetailDto } from './dto/updateAdminUserDetail.dto';
import { CreateAdminUserDto } from '../auth/dto/adminUser.dto';
import {
  sendResponse,
  NOTIFICATIONS_SERVICE,
  whatsappTemplates,
  SignupType,
  UserSubTypeCode,
  PROPERTY_SERVICE,
  getRandomCharacter,
  RequestContextService,
} from '@app/common';
import { UserFileType } from '@app/common/models/userFiles.schema';
import { UserFilesService } from '../userFiles/userFiles.service';
import { HostUserService } from '../hostUser/hostUser.service';
import { AddNewUserDto } from './dto/addNewUser.dto';
import { ChangeUserRoleDto } from './dto/changeRoleUser.dto';
import { ForgetPasswordDto } from './dto/forgetPassword.dto';
import { UserSubTypeService } from '../userSubType/userSubType.service';
import { ObjectId } from 'mongodb';
import { lastValueFrom } from 'rxjs';
import { GuestUserService } from '../guestUser/guestUser.service';
@Injectable()
export class AdminUserService {
  constructor(
    private readonly adminUserRepository: AdminUserRepository,
    @Inject(forwardRef(() => UsersService))
    private readonly userService: UsersService,
    private readonly userFilesService: UserFilesService,
    private readonly userSubTypeService: UserSubTypeService,
    private readonly companyService: CompanyService,
    private readonly passcodeService: PasscodeService,
    private readonly hostUserService: HostUserService,
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
    @Inject(NOTIFICATIONS_SERVICE) private readonly notificationService: ClientProxy,
    @Inject(PROPERTY_SERVICE)
    private readonly propertyClient: ClientProxy,
    private readonly requestContextService: RequestContextService,
    private readonly guestUserService: GuestUserService,
    private readonly configService: ConfigService,
  ) {}

  // Admin User Account
  async createAdmin(createAdminUserDto: CreateAdminUserDto) {
    const adminUser = await this.userService.adminCreate(createAdminUserDto);
    await this.adminUserRepository.create({
      employeeId: createAdminUserDto.employeeId,
      user: adminUser._id,
    });
    return sendResponse('Admin account created successfully');
  }

  getAdminUserList(getAdminUserListDto: GetAdminUserListDto) {
    return this.adminUserRepository.getAdminUserList(getAdminUserListDto);
  }

  async getAdminList() {
    return await this.adminUserRepository.getAdminList();
  }

  async getAdminUserDetailById(getUserProfileDto: GetUserProfileDto) {
    const adminUserDetail =
      await this.adminUserRepository.getAdminUserDetailById(getUserProfileDto);

    if (adminUserDetail) {
      const profileImage = await this.userFilesService.getProfileImage(
        adminUserDetail?.user?._id,
        UserFileType.PROFILE,
      );
      if (profileImage) adminUserDetail.user['fileUrl'] = profileImage?.fileUrl;
    }

    return adminUserDetail;
  }

  async updateAdminUserDetail(
    _id: Types.ObjectId,
    updateAdminUserDetailDto: UpdateAdminUserDetailDto,
  ) {
    if (updateAdminUserDetailDto?.email) {
      const checkEmail = await this.userService.findOne({
        $or: [{ email: updateAdminUserDetailDto?.email }],
      });

      if (checkEmail) {
        throw new UnprocessableEntityException('Email  already exists.');
      }
    }

    if (updateAdminUserDetailDto?.phone) {
      const checkPhone = await this.userService.findOne({
        $or: [{ phone: updateAdminUserDetailDto?.phone }],
      });

      if (checkPhone) {
        throw new UnprocessableEntityException('Phone  already exists.');
      }
    }
    return this.userService.updateAdminUserDetail(_id, updateAdminUserDetailDto);
  }

  updateUserAccountStatus(
    updateUserStatusDto: UpdateUserStatusDto,
    userId: Types.ObjectId,
    isDeactivatedBy: Types.ObjectId,
  ) {
    return this.userService.updateUserAccountStatus(updateUserStatusDto, userId, isDeactivatedBy);
  }

  async createNewUser(addNewUserDto: AddNewUserDto) {
    try {
      const userRole = await this.userSubTypeService.findOne({
        _id: new ObjectId(addNewUserDto.userSubTypeId),
      });
      let userData;

      let contextMailData: any = {};

      if (
        userRole.code === UserSubTypeCode.HHHOST ||
        userRole.code === UserSubTypeCode.PROPERTY_OWNER
      ) {
        const createUser = await this.userService.createUserAccount({
          ...addNewUserDto,
          userSubType: addNewUserDto.userSubTypeId,
          userType: userRole.userType,
        });
        userData = createUser;

        // Create a host entry for both HHHOST and PROPERTY_OWNER roles
        await this.hostUserService.createHost(createUser?._id);

        // send mail to properrty owner and HH-host
        contextMailData = {
          toMail: createUser?.email,
          userName: createUser?.firstName,
          userPortel: this.configService.get('USER_PORTAL'),
          toGuestWANumber: createUser?.countryCode.substring(1) + createUser?.phone,
        };

        const getPasscode = this.requestContextService?.getCurrentPasscode();
        const getuserIdUsingPasscode = await this.passcodeService.getPasscodeUser({
          getPasscode,
        });

        const companyDto = { hostUserId: createUser?._id };
        const getCompany = await this.companyService.getCompany(companyDto);

        if (!getCompany) {
          const createCompany = await this.companyService.createCompany({
            hostUserId: createUser?._id,
          });

          const updateCompanyIdInUser = await this.userService.updateUserCompanyId(
            createCompany.hostUserId,
            createCompany._id,
          );
          const userAccountCreated = this.notificationService.send('triggerActivity', {
            activity: 'ADMIN_CREATE_USER_ACCOUNT',
            context: {
              toMail: contextMailData?.toMail,
              userName: contextMailData?.userName,
              userPortel: this.configService.get('USER_PORTAL'),
              toGuestWANumber: contextMailData?.toGuestWANumber,
              template: {
                name: whatsappTemplates.newGuestUserSignup.templateName,
                language: {
                  code: whatsappTemplates.language,
                },
                components: [
                  {
                    type: 'body',
                    parameters: [
                      {
                        type: 'text',
                        text: `${contextMailData?.firstName}`,
                      },
                      {
                        type: 'text',
                        text: this.configService.get('USER_PORTAL'),
                      },
                    ],
                  },
                ],
              },
            },
          });
          await lastValueFrom(userAccountCreated);

          if (updateCompanyIdInUser) {
            await this.cacheManager.del(`passcode-${getuserIdUsingPasscode?.user}`);
            return updateCompanyIdInUser;
          }
        }
      } else {
        const createGuestUserDto = {
          firstName: addNewUserDto?.firstName,
          lastName: addNewUserDto?.lastName,
          countryCode: addNewUserDto?.countryCode,
          phone: addNewUserDto?.phone,
          email: addNewUserDto?.email,
          userSubType: addNewUserDto.userSubTypeId,
          userType: userRole.userType,
          type: SignupType?.CREATENEWUSER,
        };

        const guestRole = await this.userService.createUserAccount(createGuestUserDto);
        userData = guestRole;

        //create guest user referral code
        await this.guestUserService.createGuestUser({
          user: guestRole._id,
          guestReferralCode: getRandomCharacter(6),
        });

        contextMailData = {
          toMail: guestRole?.email,
          userName: guestRole?.firstName,
          userPortel: this.configService.get('USER_PORTAL'),
          toGuestWANumber: guestRole?.countryCode.substring(1) + guestRole?.phone,
        };
      }

      const userAccountCreated = this.notificationService.send('triggerActivity', {
        activity: 'ADMIN_CREATE_USER_ACCOUNT',
        context: {
          toMail: contextMailData?.toMail,
          userName: contextMailData?.userName,
          userPortel: this.configService.get('USER_PORTAL'),
          toGuestWANumber: contextMailData?.toGuestWANumber,
          template: {
            name: whatsappTemplates.newGuestUserSignup.templateName,
            language: {
              code: whatsappTemplates.language,
            },
            components: [
              {
                type: 'body',
                parameters: [
                  {
                    type: 'text',
                    text: `${contextMailData?.firstName}`,
                  },
                  {
                    type: 'text',
                    text: this.configService.get('USER_PORTAL'),
                  },
                ],
              },
            ],
          },
        },
      });
      await lastValueFrom(userAccountCreated);

      return userData;
    } catch (error) {
      throw new Error(error);
    }
  }

  // async getHostUserSubType() {
  //   return await this.userService.getUserSubTypeByCode(UserSubTypeCode.HHHOST);
  // }

  // async getPropertyOwnerUserSubType() {
  //   return await this.userService.getUserSubTypeByCode( UserSubTypeCode.PROPERTY_OWNER);
  // }

  async getHostByUserId(userId: Types.ObjectId) {
    return await this.hostUserService.getHostByUserId(userId);
  }

  async changeUserRole(changeRoleUser: ChangeUserRoleDto) {
    // Get Existing User Role
    const checkUserExistingRole = await this.userService.getUserRole(changeRoleUser?._id);
    const user = await this.userService.findOne({ _id: changeRoleUser?._id });

    // Get New User Role
    const currentSelectedRole = await this.userSubTypeService.findOne({
      _id: changeRoleUser.userSubTypeId,
    });

    if (currentSelectedRole?.code === checkUserExistingRole?.code) {
      throw new UnprocessableEntityException('User already have this role!');
    }

    if (currentSelectedRole?.code !== checkUserExistingRole?.code) {
      if (currentSelectedRole?.code === UserSubTypeCode.GUEST) {
        const contextDatas = this.propertyClient.send('getPropertyByUserId', {
          userId: changeRoleUser._id,
          role: ['HHHost', 'property_owner'],
        });
        const propertyDetail = await lastValueFrom(contextDatas);

        if (propertyDetail.length > 0) {
          throw new UnprocessableEntityException({
            data: { success: false },
            message: 'User already have the property so cannot change the role to guest',
          });
        }
      } else if (currentSelectedRole?.code === UserSubTypeCode.PROPERTY_OWNER) {
        const contextDatas = this.propertyClient.send('getPropertyByUserId', {
          userId: changeRoleUser._id,
          role: ['HHHost'],
        });
        const propertyDetail = await lastValueFrom(contextDatas);

        if (propertyDetail.length > 0) {
          throw new UnprocessableEntityException({
            data: { success: false },
            message: 'User already have the property so cannot change the role to property owner',
          });
        }
      }

      const updateRoleType = {
        userType: new ObjectId(currentSelectedRole?.userType),
        userSubType: new ObjectId(changeRoleUser?.userSubTypeId),
        _id: new ObjectId(changeRoleUser._id),
      };

      const updateRole = await this.userService.updateRole(updateRoleType);

      if (updateRole) {
        if (
          currentSelectedRole.code === UserSubTypeCode.HHHOST ||
          currentSelectedRole.code === UserSubTypeCode.PROPERTY_OWNER
        ) {
          // Change Guest User Table Record status is false
          await this.guestUserService.updateGuestUser(changeRoleUser?._id, { status: false });

          const checkExistingHost = await this.hostUserService.getHostDetail(changeRoleUser?._id);

          if (checkExistingHost) {
            await this.hostUserService.updateHostUser(changeRoleUser?._id, {
              user: changeRoleUser?._id,
              status: true,
            });
            await this.userService.updateUserData(changeRoleUser?._id, {
              userType: currentSelectedRole?.userType,
              userSubType: changeRoleUser?.userSubTypeId,
            });
          } else {
            await this.hostUserService.createHost(
              changeRoleUser?._id,
              changeRoleUser?.isServiceProvider,
            );
            const getPasscode = this.requestContextService?.getCurrentPasscode();

            const getuserIdUsingPasscode = await this.passcodeService.getPasscodeUser({
              getPasscode,
            });

            const companyDto = { hostUserId: changeRoleUser?._id };

            const getCompany = await this.companyService.getCompany(companyDto);

            if (!getCompany) {
              const createCompany = await this.companyService.createCompany({
                hostUserId: changeRoleUser?._id,
              });

              const updateCompanyIdInUser = await this.userService.updateUserCompanyId(
                createCompany.hostUserId,
                createCompany._id,
              );

              if (updateCompanyIdInUser) {
                await this.cacheManager.del(`passcode-${getuserIdUsingPasscode?.user}`);
              }
            }

            await this.userService.updateUserData(changeRoleUser?._id, {
              userType: currentSelectedRole?.userType,
              userSubType: changeRoleUser?.userSubTypeId,
            });
          }
        } else {
          await this.hostUserService.updateHostUser(changeRoleUser._id, { status: false });

          const checkExistingGuestUser = await this.guestUserService.getReferalByUser(
            changeRoleUser?._id,
          );

          if (checkExistingGuestUser) {
            await this.guestUserService.updateGuestUser(changeRoleUser?._id, {
              user: changeRoleUser?._id,
              status: true,
            });
            await this.userService.updateUserData(changeRoleUser?._id, {
              userType: currentSelectedRole?.userType,
              userSubType: changeRoleUser?.userSubTypeId,
            });
          } else {
            //create guest user referral code
            await this.guestUserService.createGuestUser({
              user: changeRoleUser?._id,
              guestReferralCode: getRandomCharacter(6),
            });
            await this.userService.updateUserData(changeRoleUser?._id, {
              userType: currentSelectedRole?.userType,
              userSubType: changeRoleUser?.userSubTypeId,
            });
          }
        }
      }
      const roleChangeNotify = this.notificationService.send('triggerActivity', {
        activity: 'USER_ROLE_CHANGE',
        context: {
          toMail: user?.email,
          userName: user?.firstName,
          userRole: currentSelectedRole?.name,
          userPortal: this.configService.get('USER_PORTAL'),
        },
      });
      await lastValueFrom(roleChangeNotify);
      return sendResponse('User role is updated', { success: true });
    }
  }

  async forgetPassword(forgetPassword: ForgetPasswordDto) {
    const result = await this.userService.forgetPassword(forgetPassword, 'admin');
    return result;
  }

  // async getOrCreateUser(addNewUserDto: GetORCreateUserDto) {
  //   let userData;

  //   userData = await this.userService.findOne({
  //     $or: [{ phone: addNewUserDto?.phone }, { email: addNewUserDto?.email }],
  //   });

  //   if (!userData) {
  //     const guestUserSubType = await this.userSubTypeService.findOne({ code: 'guest' });

  //     userData = await this.createNewUser({
  //       ...addNewUserDto,
  //       userSubTypeId: guestUserSubType._id,
  //     });
  //   }

  //   return userData;
  // }

  async getAdminDetailsByUserId(userId: Types.ObjectId) {
    return this.adminUserRepository.getAdminDetailsByUserId(userId);
  }
}
