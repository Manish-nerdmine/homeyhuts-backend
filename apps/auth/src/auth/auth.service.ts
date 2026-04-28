import {
  BadRequestException,
  Injectable,
  Inject,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { ConfigService } from '@nestjs/config';
import {
  OtpType,
  NOTIFICATIONS_SERVICE,
  TokenType,
  emailTemplates,
  countDaysBetweenDates,
} from '@app/common';
import { getHashKeys } from '../utils';
import { PasscodeService } from '../passcode/passcode.service';
import { ForgetPasswordDto, ResetPasswordDto, LoginWithOtpDto, LoginAuthDto } from './dto';
import { UsersService } from '../users/users.service';
import { UserTokenService } from '../userToken/userToken.service';
import { OtpService } from '../otp/otp.service';
import { VerifyLoginOtpDto } from './dto/verifyLoginOtp.dto';
import { ChangePasswordDto } from './dto/changePassword.dto';
import { UserFileType } from '@app/common/models/userFiles.schema';
import { UserSubTypeService } from '../userSubType/userSubType.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly passcodeService: PasscodeService,
    private readonly userService: UsersService,
    private readonly otpService: OtpService,
    private readonly userTokenService: UserTokenService,
    private readonly configService: ConfigService,
    private readonly userSubTypeService: UserSubTypeService,
    @Inject(NOTIFICATIONS_SERVICE) private readonly notificationService: ClientProxy,
  ) {}

  async validateUserCredentials({ email, password }: LoginAuthDto) {
    try {
      return await this.userService.verifyUser(email, password);
    } catch (err) {
      throw new BadRequestException('Invalid Email or Password');
    }
  }

  async login(loginAuthDto: LoginAuthDto) {
    const user = await this.validateUserCredentials(loginAuthDto);

    if (user.isAdmin) {
      throw new UnauthorizedException();
    }
    if (!user.isDeactivatedBy && !user.isDeactivatedAt && !user.status) {
      throw new BadRequestException('Account is Deactivated please contact customer ');
    }

    if (user?.isDeactivatedAt) {
      const isDeactivateAtDate = user?.isDeactivatedAt;

      const currentDate = new Date();

      const oneEightyDaysAgo = new Date();
      oneEightyDaysAgo.setDate(currentDate.getDate() - 180);

      if (isDeactivateAtDate < oneEightyDaysAgo && isDeactivateAtDate <= currentDate) {
        throw new UnprocessableEntityException(
          'This account is deactivated, Kindly contact customer support',
        );
      } // Add One More Condition Else Part After We will Delete Deactivate and Status change to True
    }

    if (user.isAdmin === false && user.isEmailVerified === false) {
      const userEmailToken = await this.userTokenService.create({
        user: user._id,
        tokenType: TokenType.EMAIL_VERIFY,
      });
      let verificationUrl = '';
      if (loginAuthDto.redirectUrl) {
        verificationUrl = `${this.configService.get('USER_PORTAL')}
        /verification-successful?token=${userEmailToken?.token}&redirectUrl=${
          loginAuthDto.redirectUrl
        }`;
      } else {
        verificationUrl = `${this.configService.get('USER_PORTAL')}
        /verification-successful?token=${userEmailToken?.token}`;
      }
      this.notificationService.emit('notify_email', {
        email: user.email,
        data: {
          verificationUrl: verificationUrl,
        },
        templateName: emailTemplates.verifyEmail.name,
        subject: emailTemplates.verifyEmail.subject,
      });

      throw new BadRequestException({
        message: 'Please check your email box and verify your email id first',
        data: {
          emailNotVerified: true,
        },
      });
    }

    await this.userService.updateLastlogin(user._id);
    const passcode = await getHashKeys();
    const passcodePayload = {
      user: user._id,
      passcode,
    };

    delete user.password;
    const passcodeInfo = await this.passcodeService.create(passcodePayload);
    const profileImage = await this.userService.getUserProfileInfo(user._id, UserFileType.PROFILE);

    return {
      user,
      fileUrl: profileImage?.fileUrl ? profileImage?.fileUrl : null,
      passcode: passcodeInfo.passcode,
    };
  }

  // Admin-Login
  async adminlogin(loginAuthDto: LoginAuthDto) {
    const user = await this.validateUserCredentials(loginAuthDto);
    if (!user.isAdmin) {
      throw new UnauthorizedException();
    }

    const passcode = await getHashKeys();
    const passcodePayload = {
      user: user._id,
      passcode,
    };
    await this.userService.updateLastlogin(user._id);
    delete user.password;
    const passcodeInfo = await this.passcodeService.create(passcodePayload);

    return {
      userInfo: user,
      passcode: passcodeInfo.passcode,
    };
  }
  // Login with Otp
  async loginWithOtp(loginWithOtpDto: LoginWithOtpDto) {
    // one fields is required
    if (loginWithOtpDto?.phone && loginWithOtpDto?.countryCode) {
      const user = await this.userService.getUserDetails({
        isAdmin: false,
        phone: loginWithOtpDto?.phone,
        countryCode: loginWithOtpDto?.countryCode,
      });

      if (!user) {
        throw new UnprocessableEntityException({
          data: {
            isExistingPhone: false,
          },
          message: 'Phone is not registered',
        });
      }
      if (!user?.status) {
        const days = await countDaysBetweenDates(user?.isDeactivatedAt, new Date());
        if (user?._id.toString() === user?.isDeactivatedBy.toString() && days < 30) {
          this.userService.userStatusUpdate(user?._id);
          return await this.otpService.create({
            phone: loginWithOtpDto?.phone,
            type: OtpType.Login,
          });
        }
        throw new UnprocessableEntityException({
          data: {
            status: false,
          },
          message: 'User account is deactivate contact admin or support ',
        });
      }
      return await this.otpService.create({
        phone: loginWithOtpDto?.phone,
        type: OtpType.Login,
      });
    }

    if (loginWithOtpDto?.email) {
      const user = await this.userService.getUserDetails({
        isAdmin: false,
        email: loginWithOtpDto?.email,
      });

      if (!user) {
        throw new UnprocessableEntityException({
          data: {
            isExistingEmail: false,
          },
          message: 'Email is not registered',
        });
      }

      if (!user?.status) {
        const days = await countDaysBetweenDates(user?.isDeactivatedAt, new Date());
        if (user?._id.toString() === user?.isDeactivatedBy.toString() && days < 30) {
          this.userService.userStatusUpdate(user?._id);
          return await this.otpService.create({
            email: loginWithOtpDto?.email,
            type: OtpType.Login,
          });
        }
        throw new UnprocessableEntityException({
          data: {
            status: false,
          },
          message: 'User account is deactivate contact admin or support ',
        });
      }
      return await this.otpService.create({
        email: loginWithOtpDto?.email,
        type: OtpType.Login,
      });
    } else {
      throw new UnprocessableEntityException('Email or phone is required ');
    }
  }

  //forget-Password
  async forgetPassword(forgetPasswordDto: ForgetPasswordDto) {
    return this.userService.forgetPassword(forgetPasswordDto, 'user');
  }

  //update-password
  async resetPassword(resetPasswordDto: ResetPasswordDto) {
    return this.userService.resetPassword(resetPasswordDto);
  }

  //change-password
  async changePassword(changePasswordDto: ChangePasswordDto) {
    return this.userService.changePassword(changePasswordDto);
  }

  //Verify Login OTP
  async verifyLoginOtp(verifyLoginOtpDto: VerifyLoginOtpDto) {
    if (!verifyLoginOtpDto.email && !verifyLoginOtpDto.phone) {
      throw new UnprocessableEntityException('Email or Phone is mandatory');
    }

    const criteria = {
      isAdmin: false,
      ...(verifyLoginOtpDto.email ? { email: verifyLoginOtpDto.email } : {}),
      ...(verifyLoginOtpDto.phone ? { phone: verifyLoginOtpDto.phone } : {}),
    };

    const user = await this.userService.getUserDetails(criteria);
    if (!user) {
      throw new BadRequestException('Invalid Email or Phone Number');
    }

    const otpCriteria = {
      otp: verifyLoginOtpDto.otp,
      type: OtpType.Login,
      ...(verifyLoginOtpDto.email ? { email: verifyLoginOtpDto.email } : {}),
      ...(verifyLoginOtpDto.phone ? { phone: verifyLoginOtpDto.phone } : {}),
    };

    const verifyOtp = await this.otpService.findOne(otpCriteria);
    if (!verifyOtp) {
      throw new BadRequestException(
        verifyLoginOtpDto.email ? 'Invalid Email OTP' : 'Invalid Phone OTP',
      );
    }

    const updateCriteria = {
      _id: user._id,
      ...(verifyLoginOtpDto.email ? { isEmailVerified: true } : {}),
      ...(verifyLoginOtpDto.phone ? { isPhoneVerified: true } : {}),
    };

    await this.userService.updateEmailAndPhoneStatus(updateCriteria);

    const getHashkey = await getHashKeys();
    const passcodePayload = {
      user: user._id,
      passcode: getHashkey,
    };

    const passcodeInfo = await this.passcodeService.create(passcodePayload);
    const profileImage = await this.userService.getUserProfileInfo(user._id, UserFileType.PROFILE);

    // Clean up OTP after successful verification
    await this.otpService.deleteOtp({ phone: otpCriteria.phone, type: OtpType.Login });

    return {
      user: {
        _id: user?._id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        countryCode: user.countryCode,
        phone: user.phone,
        isEmailVerified: user.isEmailVerified,
        isPhoneVerified: user.isPhoneVerified,
        verificationStatus: user.verificationStatus,
        companyId: user.companyId,
        userType: user.userType,
        userSubType: user.userSubType,
      },
      fileUrl: profileImage?.fileUrl || null,
      passcode: passcodeInfo.passcode,
    };
  }
}
