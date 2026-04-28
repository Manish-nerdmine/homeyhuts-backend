import {
  GetUserByIdDto,
  UpdateUserProfileDetailDto,
  UpdateUserStatusDto,
  UpdateUserVerifiedDto,
  CreateGuestUserDto,
  ResendVerificationLinkDto,
  VerifyEmailLinkDto,
  CheckTokenDto,
  GetORCreateUserDto,
  ChangeUserRoleDto
} from './dto';
import { Types } from 'mongoose';
import { ApiBody, ApiParam, ApiTags, ApiQuery } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { UserFileType } from '@app/common/models/userFiles.schema';
import {
  MongodbIdDto,
  CurrentUser,
  UserDocument,
  PasscodeAuthGuard,
  SignupType,
} from '@app/common';
import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Put,
  Patch,
  Query,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';

import { UsersService } from './users.service';
import { UpdateReactivateReasonDto } from './dto/updateReactivateReason.dto';
import { UserEmailUpdateDto } from './dto/userEmailUpdate.dto';
import { UserPhoneNumberDto } from './dto/userPhoneUpdate.dto';
import { CheckEmailforVerification } from './dto/checkEmailVerifications.dto';
import { UserProfileImageDto } from './dto/createUserProfileImage.dto';

@ApiTags('Users')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post('/guest-register')
  // @Throttle({ default: { limit: 10, ttl: 60000 } })
  async createGuestUser(@Body() createGuestUserDto: CreateGuestUserDto) {
    return this.usersService.createGuest(createGuestUserDto);
  }

  @ApiBody({ type: UserEmailUpdateDto })
  @Put('user-email-update')
  @UseGuards(PasscodeAuthGuard)
  async userEmailUpdate(@Body() userEmailUpdate: UserEmailUpdateDto) {
    return await this.usersService.userEmailUpdate(userEmailUpdate);
  }

  @ApiBody({ type: UserPhoneNumberDto })
  @Put('user-phone-update')
  @UseGuards(PasscodeAuthGuard)
  async userPhoneUpdate(@Body() userPhoneNumberDto: UserPhoneNumberDto) {
    return await this.usersService.userPhoneUpdate(userPhoneNumberDto);
  }

  @ApiBody({ type: UpdateUserProfileDetailDto })
  @ApiParam({ type: String, name: '_id' })
  @Put(':_id')
  @UseGuards(PasscodeAuthGuard)
  async updateUserProfile(
    @Param() mongodbIdDto: MongodbIdDto,
    @Body() updateUserProfileDetailDto: UpdateUserProfileDetailDto,
  ) {
    return this.usersService.updateUserProfile(mongodbIdDto._id, updateUserProfileDetailDto);
  }

  @ApiBody({ type: UpdateUserStatusDto })
  @ApiParam({ type: String, name: '_id' })
  @Patch('status/:_id')
  @UseGuards(PasscodeAuthGuard)
  async updateUserStatus(
    @Param() mongodbIdDto: MongodbIdDto,
    @Body() updateUserStatusDto: UpdateUserStatusDto,
    @CurrentUser() user: UserDocument,
  ) {
    return this.usersService.updateUserStatus(mongodbIdDto._id, updateUserStatusDto, user);
  }

  @ApiBody({ type: CheckEmailforVerification })
  @UseGuards(PasscodeAuthGuard)
  @Post('check-email-verification-status')
  async checkEmailVerificationStatus(
    @Body() checkEmailforVerification: CheckEmailforVerification,
    @CurrentUser() user: UserDocument,
  ) {
    return this.usersService.checkEmailforVerification(checkEmailforVerification.email, user?._id);
  }

  @Get('/validate-reset-password-token')
  async checkToken(@Query() checkTokenDto: CheckTokenDto) {
    return this.usersService.checkToken(checkTokenDto);
  }

  @ApiBody({ type: UpdateUserVerifiedDto })
  @ApiParam({ type: String, name: '_id' })
  @Patch('verify/:_id')
  @UseGuards(PasscodeAuthGuard)
  async updateUserVerified(
    @Param() mongodbIdDto: MongodbIdDto,
    @Body() updateUserVerifiedDto: UpdateUserVerifiedDto,
  ) {
    return this.usersService.updateUserVerified(mongodbIdDto._id, updateUserVerifiedDto);
  }

  @Post('resend-verification-link')
  async resendVerificationLink(@Body() resendVerificationLinkDto: ResendVerificationLinkDto) {
    return this.usersService.resendVerificationLink(resendVerificationLinkDto);
  }

  @Post('verify-email-link')
  async verifyEmailLink(@Body() verifyEmailLinkDto: VerifyEmailLinkDto) {
    return this.usersService.verifyEmailLink(verifyEmailLinkDto);
  }

  @Get('profile-info')
  @UseGuards(PasscodeAuthGuard)
  async getUserProfileInfo(@CurrentUser() user: UserDocument) {
    const userData = await this.usersService.getUserByUserID(user._id);
    const profileImage = await this.usersService.getUserProfileInfo(user._id, UserFileType.PROFILE);
    return { ...userData, fileUrl: profileImage?.fileUrl ? profileImage?.fileUrl : null };
  }

  @ApiBody({ type: UpdateReactivateReasonDto })
  @Patch('reactivate-status')
  @UseGuards(PasscodeAuthGuard)
  async updateUserReactivateReason(@Body() updateReactivateReasonDto: UpdateReactivateReasonDto) {
    return this.usersService.updateUserReactivateReason(updateReactivateReasonDto);
  }

  @Get('check-email-or-phone')
  @ApiQuery({ name: 'email', required: false, type: String })
  @ApiQuery({ name: 'phone', required: false, type: String })
  async checkEmailormobile(@Query('email') email: string, @Query('phone') phone: string) {
    if (!email && !phone) {
      throw new BadRequestException('Either email or phone must be provided');
    }
    const query = {};
    if (email) query['email'] = email;
    if (phone) query['phone'] = phone;

    return await this.usersService.checkEmailorPhone(query);
  }

  @ApiParam({ type: String, name: '_id' })
  @Get(':_id')
  @UseGuards(PasscodeAuthGuard)
  async getUserProfileDetailById(@Param() getUserByIdDto: GetUserByIdDto) {
    return this.usersService.getUserProfileById(getUserByIdDto);
  }

  @ApiParam({ type: String, name: '_id' })
  @Post('update-profile-image/:_id')
  @UseGuards(PasscodeAuthGuard)
  async userProfileImage(
    @Param() mongodbIdDto: MongodbIdDto,
    @Body() userProfileImageDto: UserProfileImageDto,
  ) {
    return await this.usersService.userProfileImage(mongodbIdDto._id, userProfileImageDto);
  }

  

  @MessagePattern('getUserList')
  async getUserListByIds(@Payload() userIds: Types.ObjectId[]) {
    return await this.usersService.getUserListByIds(userIds);
  }

  @MessagePattern('getHostAndOwner')
  async getHostAndOwner(@Payload() userIds: Types.ObjectId[]) {
    return await this.usersService.getHostAndOwner(userIds);
  }

  @MessagePattern('getUserById')
  async getUserById(@Payload() userId: Types.ObjectId) {
    return await this.usersService.getUserByUserID(userId);
  }

  @MessagePattern('checkEmailorPhone')
  async checkEmailorPhone(@Payload() data: object) {
    return await this.usersService.checkEmailorPhone(data);
  }

  @MessagePattern('update-phone')
  async updatePhone(data) {
    const userPhoneNumber = {
      _id: data?._id,
      countryCode: data?.countryCode,
      phone: data?.phone,
    };
    return await this.usersService.userPhoneUpdateBooking(userPhoneNumber);
  }

  @MessagePattern('update-email')
  async updateEmail(userData) {
    const userEmailUppdate = {
      _id: userData?._id,
      email: userData?.email,
    };
    return await this.usersService.userEmailUpdateBooking(userEmailUppdate);
  }

  @MessagePattern('userBasicDetails')
  async getUserBasicDetails({
    userIds,
    lookupBankDetails,
  }: {
    userIds: Types.ObjectId[];
    lookupBankDetails: boolean;
  }) {
    return await this.usersService.getUserBasicDetails(userIds, lookupBankDetails);
  }

  @MessagePattern('createUser')
  async guestSignup(@Payload() data: Record<string, any>) {
    const { email, firstName, lastName, phone, countryCode, otp } = data;
    const createGuest = {
      email,
      firstName: firstName || '',
      lastName: lastName || '',
      phone,
      countryCode,
    };

    return await this.usersService.createGuestD(createGuest);
  }

  @MessagePattern('changeRoletoTravelAgent')
  async changeRoletoTravelAgent(userId: Types.ObjectId) {
    return await this.usersService.changeRoletoTravelAgent(userId);
  }

  @MessagePattern('getTravelAgentUsers')
  async getTravelAgentUsers(@Payload() data: { page: number; pageSize: number }) {
    return await this.usersService.getTravelAgentUsers(data);
  }

  @MessagePattern('createGuestUserAgreements')
  async createGuestUserAgreements(@Payload() data: Record<string, any>) {
    return await this.usersService.createGuestUserAgreements(data);
  }

  @MessagePattern('get-or-create-user')
  async getOrCreateUser(addNewUserDto: GetORCreateUserDto) {
    return this.usersService.getOrCreateUser(addNewUserDto);
  }

  @MessagePattern('userGlobalSearch')
  async getUserGlobalSearch({ search, limit }: { limit: number; search: string }) {
    return await this.usersService.getUserGlobalSearch(search, limit);
  }
  
  @MessagePattern('update-user-role')
  async updateUserRole(changeUserRoleDto: ChangeUserRoleDto) {
    return await this.usersService.changeUserRole(changeUserRoleDto);
  }
}
