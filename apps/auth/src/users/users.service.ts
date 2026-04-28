import {
  Injectable,
  Inject,
  UnauthorizedException,
  UnprocessableEntityException,
  BadRequestException,
  forwardRef,
} from '@nestjs/common';
import {
  sendResponse,
  NOTIFICATIONS_SERVICE,
  UserDocumentType,
  TokenType,
  emailTemplates,
  whatsappTemplates,
  getRandomCharacter,
  OtpType,
  UserDocument,
  RequestContextService,
  SignupType,
  UserSubTypeCode,
} from '@app/common';
import { lastValueFrom } from 'rxjs';
import { Types } from 'mongoose';
import { ConfigService } from '@nestjs/config';
import { CACHE_MANAGER, Cache } from '@nestjs/cache-manager';
import { ClientProxy } from '@nestjs/microservices';

import { ChangePasswordDto } from '../auth/dto/changePassword.dto';
import { VerifyEmailAndPhone } from './dto/verifyEmailAndPhone.dto';
import { UserPhoneNumberDto } from './dto/userPhoneUpdate.dto';
import { PasscodeService } from '../passcode/passcode.service';
import { UserFilesService } from '../userFiles/userFiles.service';
import { UserTokenService } from '../userToken/userToken.service';
import { GuestUserService } from '../guestUser/guestUser.service';
import { GuestReferService } from '../guestRefer/guestRefer.service';
import { UserBankService } from '../userBank/userBank.service';
import { UserSubTypeService } from '../userSubType/userSubType.service';
import { ResetPasswordDto, ForgetPasswordDto, CreateAdminUserDto } from '../auth/dto';
import { UpdateAdminUserDetailDto } from '../adminUser/dto/updateAdminUserDetail.dto';
import { hashPassword, comparePassword, generateUserRandomPassword, getHashKeys } from '../utils';
import { CompanyService } from '../company/company.service';

import {
  CreateGuestUserDto,
  GetORCreateUserDto,
  ResendVerificationLinkDto,
  VerifyEmailLinkDto,
  UpdateUserRoleDto,
  CheckTokenDto,
  ChangeUserRoleDto,
} from './dto';
import { UsersRepository } from './users.repository';
import { GetUserByIdDto } from './dto/getUser.dto';
import { GetUserListDto } from './dto/getUserList.dto';
import { UpdateUserStatusDto } from './dto/updateUserStatus.dto';
import { UpdateUserVerifiedDto } from './dto/updateUserVerified.dto';
import { UserProfileImageDto } from './dto/createUserProfileImage.dto';
import { UpdateUserProfileDetailDto } from './dto/updateUserDetail.dto';
import { UserEmailUpdateDto } from './dto/userEmailUpdate.dto';
import { GetUserVerificationListDto } from './dto/getUserVerificationList.dto';
import { UpdateReactivateReasonDto } from './dto/updateReactivateReason.dto';
import { OtpService } from '../otp/otp.service';
import { UserFileType } from '@app/common/models/userFiles.schema';
import { CreateUserAccountDto } from './dto/createUserAccount.dto';
import { AdminUserService } from '../adminUser/adminUser.service';
import { HostUserService } from '../hostUser/hostUser.service';

@Injectable()
export class UsersService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly guestUserService: GuestUserService,
    private readonly userTokenService: UserTokenService,
    private readonly userSubTypeService: UserSubTypeService,
    private readonly configService: ConfigService,
    private readonly guestReferService: GuestReferService,
    private readonly passcodeService: PasscodeService,
    private readonly userFilesService: UserFilesService,
    private readonly requestContextService: RequestContextService,
    @Inject(NOTIFICATIONS_SERVICE) private readonly notificationService: ClientProxy,
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
    @Inject(forwardRef(() => OtpService))
    private readonly otpService: OtpService,
    private readonly userBankService: UserBankService,
    @Inject(forwardRef(() => AdminUserService))
    private readonly adminUserService: AdminUserService,
    private readonly companyService: CompanyService,
  ) {}

  async createGuest(createGuestUserDto: CreateGuestUserDto) {
    if (!createGuestUserDto?.email && !createGuestUserDto.phone) {
      throw new BadRequestException('Email or Phone is Mandatory!');
    } else {
      if (createGuestUserDto?.email && createGuestUserDto?.type === SignupType.SIGNUPWITHEMAIL) {
        if (await this.usersRepository.checkUserEmailExist(createGuestUserDto?.email)) {
          throw new BadRequestException('Email ID already exist, try login with email');
        } else {
          await this.otpService.verifyOtp({
            email: createGuestUserDto?.email,
            otp: createGuestUserDto?.otp,
            type: OtpType.Signup,
          });
        }
      } else if (
        createGuestUserDto?.phone &&
        createGuestUserDto?.type === SignupType.SIGNUPWITHPHONE
      ) {
        if (
          await this.usersRepository.checkUserPhoneExist(
            createGuestUserDto?.phone,
            createGuestUserDto?.countryCode,
          )
        ) {
          throw new BadRequestException('Phone already exists, try login with OTP');
        } else {
          await this.otpService.verifyOtp({
            phone: createGuestUserDto?.phone,
            otp: createGuestUserDto?.otp,
            type: OtpType.Signup,
          });
        }
      }
    }

    //Get UserSubType
    const guestSubType = await this.userSubTypeService.findOne({ code: 'guest' });

    //Check Referral Code
    let guestUser: any = null;
    if (createGuestUserDto?.referralCode) {
      guestUser = await this.guestUserService.getguestReferralCode(createGuestUserDto.referralCode);
      if (!guestUser) {
        throw new BadRequestException('Referal Code Not Found ');
      }
    }

    //create user account
    const createdUser = await this.usersRepository.create({
      ...createGuestUserDto,
      userSubType: guestSubType?._id,
      userType: guestSubType?.userType,
    });

    //create guest user referral code
    await this.guestUserService.createGuestUser({
      user: createdUser._id,
      guestReferralCode: getRandomCharacter(6),
    });
    // Refer Code ;
    if (guestUser) {
      const createGuestReferredDto = {
        user: createdUser._id,
        referredUser: guestUser.user,
      };
      await this.guestReferService.createGuestRefer(createGuestReferredDto);
    }

    let userInfo = null;
    const getHashkey = await getHashKeys();
    const passcodePayload = {
      user: createdUser._id,
      passcode: getHashkey,
    };

    const passcodeInfo = await this.passcodeService.create(passcodePayload);
    const profileImage = await this.getUserProfileInfo(createdUser._id, UserFileType.PROFILE);

    if (createGuestUserDto?.phone && createGuestUserDto?.type === SignupType.SIGNUPWITHPHONE) {
      const verifyEmailAndPhone = {
        isPhoneVerified: true,
        _id: createdUser?._id,
      };
      await this.usersRepository.updateEmailAndPhoneStatus(verifyEmailAndPhone);
      userInfo = await this.getUserDetails({
        isAdmin: false,
        phone: createGuestUserDto?.phone,
      });
    } else if (
      createGuestUserDto?.email &&
      createGuestUserDto?.type === SignupType.SIGNUPWITHEMAIL
    ) {
      const verifyEmailAndPhone = {
        isEmailVerified: true,
        _id: createdUser?._id,
      };
      await this.usersRepository.updateEmailAndPhoneStatus(verifyEmailAndPhone);
      userInfo = await this.getUserDetails({
        isAdmin: false,
        email: createGuestUserDto?.email,
      });
    }

    try {
      if (userInfo?.email && !userInfo?.isEmailVerified && createdUser?.phone) {
        const userEmailToken = await this.userTokenService.create({
          user: createdUser._id,
          tokenType: TokenType.EMAIL_VERIFY,
        });
        let verificationUrl = '';
        if (createGuestUserDto.redirectUrl) {
          verificationUrl = `${this.configService.get(
            'USER_PORTAL',
          )}/verification-successful?token=${userEmailToken?.token}&redirectUrl=${
            createGuestUserDto.redirectUrl
          }`;
        } else {
          verificationUrl = `${this.configService.get(
            'USER_PORTAL',
          )}/verification-successful?token=${userEmailToken?.token}`;
        }

        const userVerifyEmail = this.notificationService.send('triggerActivity', {
          activity: 'USER_REGISTER_VERIFY_MAIL',
          context: {
            toMail: createGuestUserDto?.email,
            userName: `${createdUser.firstName}`,
            verificationUrl: verificationUrl,
          },
        });
        await lastValueFrom(userVerifyEmail);
      }

      const userWelcomeEmail = this.notificationService.send('triggerActivity', {
        activity: 'USER_REGISTER_MAIL',
        context: {
          toMail: userInfo?.email,
          toPhone: userInfo?.phone,
          userName: `${createdUser.firstName}`,
          verificationUrl: `${this.configService.get('USER_PORTAL')}
            /account/profile-info`,
          toGuestWANumber: userInfo?.countryCode + userInfo?.phone,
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
                    text: `${createGuestUserDto?.firstName}`,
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
      await lastValueFrom(userWelcomeEmail);
    } catch (error) {
      console.log(error, 'Email Not Send');
    }

    return {
      user: userInfo,
      fileUrl: profileImage?.fileUrl ? profileImage?.fileUrl : null,
      passcode: passcodeInfo.passcode,
    };
  }

  async verifyUser(email: string, password: string) {
    const user = await this.usersRepository.getUserWithCondition({ email: email });
    const passwordIsValid = await comparePassword(user.password, password);

    if (!passwordIsValid) {
      throw new BadRequestException('Invalid Password');
    }

    return user;
  }

  async findOneAndUpdate(_id: string, phone?: string, email?: string, countryCode?: string) {
    return this.usersRepository.findOneAndUpdate(
      { _id },
      { $set: { phone: phone, email: email, countryCode: countryCode } },
    );
  }

  async updateEmailAndPhoneStatus(verifyEmailAndPhone: VerifyEmailAndPhone) {
    await this.usersRepository.updateEmailAndPhoneStatus(verifyEmailAndPhone);
  }

  async updatePassword(_id: string, password: string) {
    return this.usersRepository.findOneAndUpdate({ _id }, { $set: { password: password } });
  }

  async forgetPassword(forgetPasswordDto: ForgetPasswordDto, role: string) {
    const user = await this.usersRepository.findOne(
      { email: forgetPasswordDto.email, isAdmin: true },
      { _id: 1, email: 1, firstName: 1, isAdmin: 1 },
    );

    if (!user) {
      throw new BadRequestException('register email not found ');
    }

    const userEmailToken = await this.userTokenService.create({
      user: user._id,
      tokenType: TokenType.RESET_PASSWORD,
    });

    let resetPasswordUrl = '';
    if (role === 'admin' && user?.isAdmin === true) {
      resetPasswordUrl = `${this.configService.get('ADMIN_PORTAL')}/admin-reset-password?token=${
        userEmailToken.token
      }`;
    }
    if (role === 'user' && user.isAdmin === false) {
      resetPasswordUrl = `${this.configService.get('USER_PORTAL')}/reset-password?token=${
        userEmailToken.token
      }`;
    }

    if (resetPasswordUrl !== '') {
      this.notificationService.emit('notify_email', {
        email: user.email,
        data: {
          resetPasswordUrl: resetPasswordUrl,
          username: `${user.firstName}`,
        },
        templateName: emailTemplates.forgotPassword.name,
        subject: emailTemplates.forgotPassword.subject,
      });
    }
    return sendResponse(
      'An email will be sent to your registered email for a password reset if valid.',
    );
  }

  async resetPassword(resetPasswordDto: ResetPasswordDto) {
    const userInfo = await this.userTokenService.findOne({
      tokenType: TokenType.RESET_PASSWORD,
      token: resetPasswordDto?.token,
    });

    if (!userInfo) {
      throw new UnprocessableEntityException('Link Got Expired.');
    }

    await this.usersRepository.findOneAndUpdate(
      { _id: userInfo?.user },
      { $set: { password: await hashPassword(resetPasswordDto.password) } },
    );

    await this.userTokenService.deleteToken({
      tokenType: TokenType.RESET_PASSWORD,
      user: userInfo?.user,
    });

    return sendResponse('Password Successfully Change');
  }

  async adminCreate(createAdminUserDto: CreateAdminUserDto) {
    const checkEmail = await this.findOne({
      $or: [{ email: createAdminUserDto?.email }],
    });

    if (checkEmail) {
      throw new UnprocessableEntityException('Email already exists.');
    }

    if (createAdminUserDto?.phone) {
      const checkPhone = await this.findOne({
        $or: [{ phone: createAdminUserDto?.phone }],
      });

      if (checkPhone) {
        throw new UnprocessableEntityException('Phone already exists.');
      }
    }

    const generatePassword = await generateUserRandomPassword();
    const password = await hashPassword(generatePassword);

    const adminUser = await this.usersRepository.create({
      ...createAdminUserDto,
      password: password,
      isAdmin: true,
    });

    const userRole = await this.userSubTypeService.findOne({
      _id: adminUser?.userSubType,
    });

    await lastValueFrom(
      this.notificationService.send('triggerActivity', {
        activity: 'ADMIN_CREATE_ACCOUNT',
        context: {
          toMail: adminUser?.email,
          userName: adminUser?.firstName,
          userEmail: adminUser?.email,
          password: generatePassword,
          role: userRole?.name,
          adminUrl: `${this.configService.get('ADMIN_PORTAL')}`,
        },
      }),
    );

    return adminUser._id;
  }

  async getuser(getuserDto: GetUserByIdDto) {
    return this.usersRepository.findOne({ ...getuserDto });
  }

  async getusers() {
    return this.usersRepository.find({});
  }

  async getUser(getUserDto: GetUserListDto) {
    return this.usersRepository.findOne({ ...getUserDto });
  }

  async findOne(condition) {
    return this.usersRepository.findOne(condition);
  }

  async getOrCreateUser(addNewUserDto: GetORCreateUserDto) {
    let userData;

    userData = await this.usersRepository.findOne({
      $or: [{ phone: addNewUserDto?.phone }, { email: addNewUserDto?.email }],
    });

    if (!userData) {
      const guestUserSubType = await this.userSubTypeService.findOne({ code: 'guest' });

      userData = await this.usersRepository.create({
        firstName: addNewUserDto?.firstName,
        lastName: addNewUserDto?.lastName,
        email: addNewUserDto?.email,
        phone: addNewUserDto?.phone,
        countryCode: addNewUserDto?.countryCode,
        userType: guestUserSubType?.userType,
        userSubType: guestUserSubType._id,
      });
      userData.isCreated = true;
    } else {
      userData.isCreated = false;
    }
    userData = await this.usersRepository.getUserWithCondition({_id: userData._id})
    const getHashkey = await getHashKeys();
    const passcodePayload = {
      user: userData._id,
      passcode: getHashkey,
    };
    const passcodeInfo = await this.passcodeService.create(passcodePayload);
    const profileImage = await this.getUserProfileInfo(userData._id, UserFileType.PROFILE);
    return {
      user: {
        _id: userData?._id,
        firstName: userData.firstName,
        lastName: userData.lastName,
        email: userData.email,
        countryCode: userData.countryCode,
        phone: userData.phone,
        isEmailVerified: userData.isEmailVerified,
        isPhoneVerified: userData.isPhoneVerified,
        verificationStatus: userData.verificationStatus,
        companyId: userData.companyId,
        userType: userData.userType,
        userSubType: userData.userSubType,
      },
      fileUrl: profileImage?.fileUrl || null,
      passcode: passcodeInfo.passcode,
    };
  }

  async getUserProfileInfo(user, type) {
    return await this.userFilesService.getProfileImage(user, type);
  }

  async getUserDetails(getUserDto: Partial<UserDocumentType>) {
    return this.usersRepository.getUserWithCondition(getUserDto);
  }

  async getUserProfileList(getUserListDto: GetUserListDto) {
    return await this.usersRepository.getUserProfileList(getUserListDto);
  }

  async getUserProfileById(getUserByIdDto: GetUserByIdDto) {
    const currentUser = this.requestContextService.getCurrentUser();

    if (!currentUser?.isAdmin && currentUser?._id != getUserByIdDto?._id) {
      throw new BadRequestException('User not found');
    }

    const guestUser = await this.usersRepository.getUserProfileById(getUserByIdDto);

    const userBankDetail = await this.userBankService.getBankDetails(guestUser?._id);

    const adminUser = await this.adminUserService.getAdminDetailsByUserId(guestUser?._id);

    if (guestUser) {
      const guestReferal = await this.guestUserService.getReferalByUser(guestUser?._id);
      guestUser['referalCode'] = guestReferal?.guestReferralCode;
    }

    return {
      ...guestUser,
      userBankDetail,
      adminDetails: adminUser || null,
    };
    
  }

  async getUserByUserID(userId: Types.ObjectId) {
    return this.usersRepository.getUserById(userId);
  }
  
  getVerificationUserList(getUserVerificationListDto: GetUserVerificationListDto) {
    return this.usersRepository.getVerificationUserList(getUserVerificationListDto);
  }

  updateUserVerified(_id: Types.ObjectId, updateUserVerifiedDto: UpdateUserVerifiedDto) {
    const currentUser = this.requestContextService.getCurrentUser();

    if (!currentUser?.isAdmin && currentUser?._id != _id) {
      throw new BadRequestException('User not found');
    }

    return this.usersRepository.updateUserVerified(_id, updateUserVerifiedDto);
  }

  async updateUserReactivateReason(updateReactivateReasonDto: UpdateReactivateReasonDto) {
    const currentUser = this.requestContextService.getCurrentUser();

    if (!currentUser?.isAdmin && currentUser?._id != updateReactivateReasonDto?.userId) {
      throw new BadRequestException('User not found');
    }

    const reactivateUser = await this.usersRepository.updateUserReactivate(
      updateReactivateReasonDto?.userId,
    );

    if (reactivateUser) {
      const userReactivate = this.notificationService.send('triggerActivity', {
        activity: 'USER_ACCOUNT_REACTIVATE',
        context: {
          toMail: reactivateUser?.email,
          userName: reactivateUser?.firstName,
        },
      });
      await lastValueFrom(userReactivate);
    }

    return sendResponse('Account Reactivate Successfully');
  }

  async updateUserProfile(
    _id: Types.ObjectId,
    updateUserProfileDetailDto: UpdateUserProfileDetailDto,
  ) {
    const { email, phone, countryCode, profileImage } = updateUserProfileDetailDto;

    const currentUser = this.requestContextService.getCurrentUser();

    if (!currentUser?.isAdmin && currentUser?._id != _id) {
      throw new BadRequestException('User not found');
    }

    const existingRecord = await this.usersRepository.findOne({ _id });

    let emailInUse = false;
    let phoneInUse = false;

    if (email && existingRecord?.email !== email) {
      const existingEmail = await this.usersRepository.findOne({ email });
      if (existingEmail) {
        emailInUse = true;
      }
    }

    if (phone && existingRecord?.phone !== phone) {
      const existingPhone = await this.usersRepository.findOne({ phone, countryCode });
      if (existingPhone) {
        phoneInUse = true;
      }
    }

    if (emailInUse && phoneInUse) {
      throw new BadRequestException('Both email and phone number are already in use');
    } else if (emailInUse) {
      throw new BadRequestException('Email already in use');
    } else if (phoneInUse) {
      throw new BadRequestException('Phone number already in use');
    }

    if (profileImage) {
      await this.userFilesService.userProfileImage(_id, profileImage);
    }

    return this.usersRepository.updateUserProfile(_id, updateUserProfileDetailDto);
  }

  async updateUserStatus(
    _id: Types.ObjectId,
    updateUserStatusDto: UpdateUserStatusDto,
    user: UserDocument,
  ) {
    const currentUser = this.requestContextService.getCurrentUser();

    if (!currentUser?.isAdmin && currentUser?._id != _id) {
      throw new BadRequestException('User not found');
    }

    const userType = await this.userSubTypeService.findOne({ _id: user?.userSubType });
    this.passcodeService.deleteAllPasscode(_id);
    const updatedUser = await this.usersRepository.updateUserStatus(
      _id,
      updateUserStatusDto,
      user?._id,
    );

    if (updatedUser?.status === false) {
      this.passcodeService.deleteAllPasscode(_id);
      await this.userTokenService.deleteToken({
        tokenType: TokenType.RESET_PASSWORD,
        user: _id,
      });
      if (userType?.code === 'guest') {
        const userAccount = this.notificationService.send('triggerActivity', {
          activity: 'USER_ACCOUNT_DEAVTIVITED_BY_USERS',
          context: {
            toMail: updatedUser?.email,
            userName: updatedUser?.firstName,
          },
        });
        await lastValueFrom(userAccount);
      } else {
        const userAccountAdmin = this.notificationService.send('triggerActivity', {
          activity: 'USER_ACCOUNT_DEAVTIVITED_BY_ADMIN',
          context: {
            toMail: updatedUser?.email,
            userName: updatedUser?.firstName,
            reasons: updateUserStatusDto?.deactivateReason,
          },
        });
        await lastValueFrom(userAccountAdmin);
      }
    }

    return updatedUser;
  }

  async updateAdminUserDetail(
    _id: Types.ObjectId,
    updateAdminUserDetailDto: UpdateAdminUserDetailDto,
  ) {
    if (updateAdminUserDetailDto.password) {
      const password = await hashPassword(updateAdminUserDetailDto.password);
      updateAdminUserDetailDto.password = password;
    }
    return this.usersRepository.updateAdminUserDetail(_id, updateAdminUserDetailDto);
  }

  async resendVerificationLink(resendVerificationLinkDto: ResendVerificationLinkDto) {
    const user = await this.usersRepository.findOne({
      email: resendVerificationLinkDto.email,
      isAdmin: false,
    });

    if (!user) {
      throw new UnprocessableEntityException('Invalid Email.');
    }

    if (user && user.isEmailVerified) {
      throw new UnprocessableEntityException('Email already verified.');
    }
    //send otp to email
    const otp = await this.otpService.create({
      email: user?.email,
      type: OtpType.EmailVerification,
    });

    const userVerifyEmail = this.notificationService.send('triggerActivity', {
      activity: 'USER_REGISTER_VERIFY_MAIL',
      context: {
        toMail: user?.email,
        otp: otp?.otp,
      },
    });
    await lastValueFrom(userVerifyEmail);
  }

  async verifyEmailLink(verifyEmailLinkDto: VerifyEmailLinkDto) {
   const verifyOtp = await this.otpService.verifyOtp({
    email: verifyEmailLinkDto?.email,
    otp: verifyEmailLinkDto?.otp,
    type: OtpType.Verification,
   });
   console.log("verifyOtp", verifyOtp);
   if(!verifyOtp) {
    throw new UnprocessableEntityException('Invalid OTP.');
   }



    // if (!user) {
    //   throw new UnprocessableEntityException('User not found.');
    // }

    // if (user && user.isEmailVerified) {
    //   throw new UnprocessableEntityException('Email already verified.');
    // }

    await this.usersRepository.findOneAndUpdate(
      {
        email: verifyEmailLinkDto?.email,
        isAdmin: false,
      },
      {
        isEmailVerified: true,
      },
    );

    return {
      data: { email: verifyEmailLinkDto?.email },
      message: 'User email verified successfully',
    };
  }

  async changePassword(changePasswordDto: ChangePasswordDto) {
    const currentUser = this.requestContextService.getCurrentUser();

    await this.verifyUser(currentUser?.email, changePasswordDto?.oldPassword);

    await this.usersRepository.findOneAndUpdate(
      { _id: currentUser?._id },
      { $set: { password: await hashPassword(changePasswordDto.newPassword) } },
    );

    return sendResponse('Password updated successfully');
  }

  async updateRole(updateRoleType: UpdateUserRoleDto) {
    return await this.usersRepository.updateRoleType(updateRoleType);
  }

  async updateLastlogin(_id: Types.ObjectId) {
    await this.usersRepository.findOneAndUpdate(
      { _id: _id },
      { $set: { lastLoggedIn: new Date() } },
    );
  }

  async updateUserAccountStatus(
    updateUserStatusDto: UpdateUserStatusDto,
    userId: Types.ObjectId,
    isDeactivatedBy: Types.ObjectId,
  ) {
    const user = await this.usersRepository.findOne({ _id: userId });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    if (user?.status === false) {
      await this.usersRepository.updateUserStatus(userId, updateUserStatusDto, isDeactivatedBy);
    }

    const userDeacivate = await this.usersRepository.updateUserStatus(
      userId,
      updateUserStatusDto,
      isDeactivatedBy,
    );
    const userAccount = this.notificationService.emit('notify_whatsapp', {
      activity: 'USER_ACCOUNT_DEAVTIVITED_BY_USERS',
      context: {
        userName: userDeacivate?.firstName,
      },
    });
    await lastValueFrom(userAccount);
    this.passcodeService.deleteAllPasscode(userId);
    return sendResponse('Account is Deactivated ');
  }

  async userProfileImage(userId, userProfileImageDto: UserProfileImageDto) {
    const currentUser = this.requestContextService.getCurrentUser();

    if (!currentUser?.isAdmin && currentUser?._id != userId) {
      throw new BadRequestException('User not found');
    }

    return await this.userFilesService.userProfileImage(userId, userProfileImageDto);
  }

  async updateUserCompanyId(userId, companyId) {
    return await this.usersRepository.updateUserCompanyId(userId, companyId);
  }

  async getUserListByIds(userIds: Types.ObjectId[]) {
    const getHostData = await this.usersRepository.getUserListByIds(userIds);
    return getHostData[0].records;
  }

  async getHostAndOwner(userIds: Types.ObjectId[]) {
    const getHostData = await this.usersRepository.getHostAndOwner(userIds);
    return getHostData[0].records;
  }

  async checkToken(checkTokenDto: CheckTokenDto) {
    const tokens = await this.userTokenService.checkToken(checkTokenDto.token);
    if (!tokens) {
      return {
        isExpired: true,
        message: 'Invalid token',
      };
    }
    return {
      isExpired: false,
      message: 'Valid token',
    };
  }

  async getUserRole(_id: Types.ObjectId) {
    const getUser = await this.usersRepository.getUserRole(_id);
    const getUserSubType = await this.userSubTypeService.findOne({ _id: getUser.userSubType });
    return getUserSubType;
  }

  async userEmailUpdate(userEmailUpdate: UserEmailUpdateDto) {
    const currentUser = this.requestContextService.getCurrentUser();

    if (!currentUser?.isAdmin && currentUser?._id != userEmailUpdate?._id) {
      throw new BadRequestException('User not found');
    }

    const existingUser = await this.usersRepository.findOne({ email: userEmailUpdate?.email });

    if (existingUser) {
      throw new BadRequestException('Email is already exits try another email');
    }

    await this.otpService.verifyOtp({
      email: userEmailUpdate?.email,
      otp: userEmailUpdate?.otp,
      type: OtpType.Verification,
    });

    await this.usersRepository.userEmailUpdate(userEmailUpdate);

    return sendResponse('User email updated successfully');
  }

  async userPhoneUpdate(userPhoneNumber: UserPhoneNumberDto) {
    const currentUser = this.requestContextService.getCurrentUser();

    if (!currentUser?.isAdmin && currentUser?._id != userPhoneNumber?._id) {
      throw new BadRequestException('User not found');
    }

    const existingPhone = await this.findOne({
      phone: userPhoneNumber?.phone,
      countryCode: userPhoneNumber?.countryCode,
    });

    if (existingPhone) {
      throw new UnprocessableEntityException('phone Number is already Use ');
    }

    const userInfo = await this.usersRepository.findOne({ _id: userPhoneNumber._id });

    if (!userInfo) {
      throw new BadRequestException('user not found');
    }

    if (userPhoneNumber?.phone && userPhoneNumber.countryCode !== '+91') {
      if (!userInfo.email) {
        throw new BadRequestException('Please enter your email to update international number ');
      }
      if (!userInfo?.isEmailVerified) {
        throw new BadRequestException('Email is not verifyed please verify ');
      }
    } else {
      await this.otpService.verifyOtp({
        phone: userPhoneNumber?.phone,
        otp: userPhoneNumber?.otp,
        type: OtpType.Verification,
      });
    }

    await this.usersRepository.userPhoneUpdate(userPhoneNumber);
    const userData = await this.usersRepository.findOne({ _id: userPhoneNumber._id });
    try {
      const userEmailNotify = this.notificationService.send('triggerActivity', {
        activity: 'USER_PHONE_UPDATE',
        context: {
          toMail: userData?.email,
          userName: userData?.firstName,
          toGuestWANumber: userPhoneNumber?.countryCode.substring(1) + userPhoneNumber?.phone,
          template: {
            name: whatsappTemplates.change_phone.templateName,
            language: {
              code: whatsappTemplates.language,
            },
            components: [
              {
                type: 'body',
                parameters: [
                  {
                    type: 'text',
                    text: `${userData?.firstName}`,
                  },
                ],
              },
            ],
          },
        },
      });
      await lastValueFrom(userEmailNotify);
    } catch (err) {
      console.log(err);
    }
    try {
      const userEmailNotify = this.notificationService.send('triggerActivity', {
        activity: 'USER_PHONE_UPDATE',
        context: {
          toMail: userData?.email,
          userName: userData?.firstName,
          toGuestWANumber: userPhoneNumber?.countryCode.substring(1) + userPhoneNumber?.phone,
          template: {
            name: whatsappTemplates.change_phone.templateName,
            language: {
              code: whatsappTemplates.language,
            },
            components: [
              {
                type: 'body',
                parameters: [
                  {
                    type: 'text',
                    text: `${userData?.firstName}`,
                  },
                ],
              },
            ],
          },
        },
      });
      await lastValueFrom(userEmailNotify);
    } catch (err) {
      console.log(err);
    }
    return userData;
  }

  async createUserAccount(createUserAccountDto: CreateUserAccountDto) {
    if (!createUserAccountDto?.email && !createUserAccountDto.phone) {
      throw new UnprocessableEntityException('Email or Phone is Mandatory!');
    }

    if (createUserAccountDto?.email !== null && createUserAccountDto?.email !== undefined) {
      const existingEmail = await this.usersRepository.findOne({
        email: createUserAccountDto?.email,
      });

      if (existingEmail) {
        throw new UnprocessableEntityException('Email ID already exist, try login with email');
      }
    }

    if (createUserAccountDto?.phone !== null && createUserAccountDto?.phone !== undefined) {
      const existingPhone = await this.usersRepository.findOne({
        phone: createUserAccountDto?.phone,
        countryCode: createUserAccountDto?.countryCode,
      });

      if (existingPhone) {
        throw new UnprocessableEntityException('Phone already exists, try login with OTP');
      }
    }
    const createUser = await this.usersRepository.create(createUserAccountDto);

    if (!createUser) {
      throw new BadRequestException('User account not created');
    }
    return createUser;
  }

  async updateUserData(_id: Types.ObjectId, data: Partial<UserDocument>) {
    return await this.usersRepository.updateUserData(_id, data);
  }

  async userStatusUpdate(_id: Types.ObjectId) {
    await this.usersRepository.findOneAndUpdate({ _id: _id }, { $set: { status: true } });
  }

  async checkEmailforVerification(email: string, userId: Types.ObjectId) {
    const currentUser = this.requestContextService.getCurrentUser();

    if (!currentUser?.isAdmin && currentUser?._id != userId) {
      throw new BadRequestException('User not found');
    }

    const user = await this.usersRepository.findOne({ email: email });
    if (!user) {
      const userDetails = await this.usersRepository.findOneAndUpdate(
        { _id: userId },
        { email: email },
      );
      const userEmailToken = await this.userTokenService.create({
        user: userDetails._id,
        tokenType: TokenType.EMAIL_VERIFY,
      });
      let verificationUrl = '';
      {
        //prettier-ignore
        verificationUrl = `${this.configService.get('USER_PORTAL')}/verification-successful?token=${userEmailToken?.token}`;

        const userVerifyEmail = this.notificationService.send('triggerActivity', {
          activity: 'USER_REGISTER_VERIFY_MAIL',
          context: {
            toMail: userDetails?.email,
            userName: `${userDetails.firstName}`,
            verificationUrl: verificationUrl,
          },
        });
        await lastValueFrom(userVerifyEmail);
        return {
          statusCode: 201,
          message: 'Email Not found',
        };
      }
    }
    throw new UnprocessableEntityException('Email already exists');
  }

  async checkUserEmailExist(email: string) {
    return this.usersRepository.checkUserEmailExist(email);
  }

  async checkUserPhoneExist(phone: string, countryCode: string) {
    return this.usersRepository.checkUserPhoneExist(phone, countryCode);
  }

  async checkEmailorPhone(data) {
    return this.usersRepository.checkEmailorPhone(data);
  }
  async userPhoneUpdateBooking(userPhoneNumber: UserPhoneNumberDto) {
    const existingPhone = await this.findOne({
      phone: userPhoneNumber?.phone,
      countryCode: userPhoneNumber?.countryCode,
    });
    if (existingPhone) {
      return false;
    }
    await this.usersRepository.userPhoneUpdate(userPhoneNumber);
    const userData = await this.usersRepository.findOne({ _id: userPhoneNumber._id });
    return userData;
  }

  async userEmailUpdateBooking(userEmailUpdate: UserEmailUpdateDto) {
    const existingUser = await this.usersRepository.findOne({ email: userEmailUpdate?.email });

    if (existingUser) {
      return false;
    }

    await this.usersRepository.userEmailUpdate(userEmailUpdate);
    return await this.usersRepository.findOne({ _id: userEmailUpdate._id });
  }

  async getUserDataForCache(_id: Types.ObjectId) {
    return await this.usersRepository.getUserDataForCache(_id);
  }

  async getUserBasicDetails(userIds: Types.ObjectId[], lookupBankDetails: boolean) {
    return await this.usersRepository.getUserBasicDetails(userIds, lookupBankDetails);
  }

  async getUserGlobalSearch(search: string, limit: number) {
    return await this.usersRepository.getUserGlobalSearch(search, limit);
  }

  async changeRoletoTravelAgent(userId: Types.ObjectId) {
    const userSubType = await this.userSubTypeService.findOne({ code: 'travelAgent' });
    const userKey = userId.toString();
    await this.cacheManager.del(`USER:${userKey}`);
    return await this.usersRepository.findOneAndUpdate(
      { _id: userId },
      { userSubType: userSubType._id, userType: userSubType.userType },
    );
  }

  async getTravelAgentUsers(data: { page: number; pageSize: number }) {
    return await this.usersRepository.getTravelAgentUsers(data);
  }

  async createGuestUserAgreements(data: Record<string, any>) {
    const isUser = await this.usersRepository.findOne({
      $or: [{ email: data?.email }, { phone: data?.phone }],
    });
    if (!isUser) {
      const userSubType = await this.userSubTypeService.findOne({ code: 'property_owner' });
      const userInfo = await this.usersRepository.create({
        firstName: data?.firstName,
        lastName: data?.lastName,
        email: data?.email,
        phone: data?.phone,
        countryCode: data?.countryCode,
        userSubType: userSubType?._id,
        userType: userSubType?.userType,
      });

      // await this.hostUserService.createHost(
      //   userInfo?._id,
      // );

      try {
        if (userInfo?.email && !userInfo?.isEmailVerified && userInfo?.phone) {
          let verificationUrl = '';
          const userEmailToken = await this.userTokenService.create({
            user: userInfo._id,
            tokenType: TokenType.EMAIL_VERIFY,
          });
          verificationUrl = `${this.configService.get(
            'USER_PORTAL',
          )}/verification-successful?token=${userEmailToken?.token}`;
        }

        const userWelcomeEmail = this.notificationService.send('triggerActivity', {
          activity: 'USER_REGISTER_MAIL',
          context: {
            toMail: userInfo?.email,
            toPhone: userInfo?.phone,
            userName: `${userInfo.firstName}`,
            verificationUrl: `${this.configService.get('USER_PORTAL')}/account/profile-info`,
            toGuestWANumber: userInfo?.countryCode + userInfo?.phone,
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
                      text: `${userInfo?.firstName}`,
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
        await lastValueFrom(userWelcomeEmail);
        return userInfo;
      } catch (error) {
        console.log(error, 'Email Not Send');
      }
    }
  }

  async createGuestD(data: Record<string, any>) {
    const isUser = await this.usersRepository.findOne({
      $or: [{ email: data?.email }, { phone: data?.phone }],
    });
    if (!isUser) {
      const guestSubType = await this.userSubTypeService.findOne({ code: 'guest' });
      await this.usersRepository.create({
        firstName: data?.firstName,
        lastName: data?.lastName,
        email: data?.email,
        phone: data?.phone,
        countryCode: data?.countryCode,
        userSubType: guestSubType?._id,
        userType: guestSubType?.userType,
      });
    }
  }

  async changeUserRole(changeUserRoleDto: ChangeUserRoleDto){
    const userInfo = await this.usersRepository.findOneAndUpdate({_id: changeUserRoleDto._id},{$set: {userSubType: changeUserRoleDto?.userSubTypeId, userType: changeUserRoleDto?.userType?._id}})
    return userInfo
  }
}
