import { Types } from 'mongoose';
import { ApiBody, ApiTags, ApiParam } from '@nestjs/swagger';
import { Body, Controller, Get, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import {
  AdminAuthGuard,
  CurrentUser,
  Messages,
  MongodbIdDto,
  Permissions,
  UserDocument,
} from '@app/common';

import { CreateAdminUserDto } from '../auth/dto';
import { UpdateUserStatusDto } from '../users/dto';
import { PasscodeAuthGuard } from '../lib/guards/passcodeAuth.guard';

import { GetUserProfileDto } from './dto/getUserProfile.dto';
import { GetAdminUserListDto } from './dto/getAdminUserList.dto';
import { UpdateAdminUserDetailDto } from './dto/updateAdminUserDetail.dto';
import { ForgetPasswordDto } from './dto/forgetPassword.dto';
import { ChangeUserRoleDto } from './dto/changeRoleUser.dto';
import { AdminUserService } from './adminUser.service';
import { AddNewUserDto } from './dto/addNewUser.dto';
import { MessagePattern } from '@nestjs/microservices';

@ApiTags('Admin User')
@Controller('admin-user')
export class AdminUserController {
  constructor(private readonly adminUserService: AdminUserService) {}

  @ApiBody({ type: CreateAdminUserDto })
  @Post('register')
  @Permissions('adminUser:create')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async create(@Body() createAdminUserDto: CreateAdminUserDto) {
    return await this.adminUserService.createAdmin(createAdminUserDto);
  }

  @Put('/change-role')
  @Permissions('changeUserRole:update')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async changeRole(@Body() changeUserRoleDto: ChangeUserRoleDto) {
    return this.adminUserService.changeUserRole(changeUserRoleDto);
  }

  // @MessagePattern('get-host-user-sub-type')
  // async getHostUserRole() {
  //   return await this.adminUserService.getHostUserSubType();
  // }

  // @MessagePattern('get-property-owner-user-sub-type')
  // async getPropertyOwnerUserRole() {
  //   return await this.adminUserService.getPropertyOwnerUserSubType();
  // }


  // @MessagePattern('update-user-role')
  // async updateUserRole(changeUserRoleDto: ChangeUserRoleDto) {
  //   return await this.adminUserService.changeUserRole(changeUserRoleDto);
  // }

  @ApiBody({ type: UpdateAdminUserDetailDto })
  @ApiParam({ type: String, name: '_id' })
  @Put('/:_id')
  @Permissions('adminUser:update')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async updateAdminUserDetail(
    @Param() mongodbIdDto: MongodbIdDto,
    @Body() updateAdminUserDetailDto: UpdateAdminUserDetailDto,
  ) {
    return this.adminUserService.updateAdminUserDetail(mongodbIdDto._id, updateAdminUserDetailDto);
  }

  @Post('/addUser')
  @Permissions('adminUser:create')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async createUser(@Body() addNewUserDto: AddNewUserDto) {
    return this.adminUserService.createNewUser(addNewUserDto);
  }

  @Get('/admin-list')
  @Permissions('adminList:read')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async getAdminUserList(@Query() getAdminUserListDto: GetAdminUserListDto) {
    return this.adminUserService.getAdminUserList(getAdminUserListDto);
  }

  @Get('/get-admins')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async getAdminsList() {
    return await this.adminUserService.getAdminList();
  }

  @ApiParam({ type: String, name: '_id' })
  @Get('/:_id')
  @Permissions('adminUser:read')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async getAdminUserDetailById(@Param() getUserProfileDto: GetUserProfileDto) {
    return this.adminUserService.getAdminUserDetailById(getUserProfileDto);
  }

  @ApiParam({ type: String, name: 'userId' })
  @Put('/status/:userId')
  @Permissions('adminAccountStatus:update')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  async updateUserAccountStatus(
    @Param() params: { userId: Types.ObjectId },
    @Body() updateUserStatusDto: UpdateUserStatusDto,
    @CurrentUser() user: UserDocument,
  ) {
    const userId = params.userId;
    const isDeactivatedBy = user?._id;
    return this.adminUserService.updateUserAccountStatus(
      updateUserStatusDto,
      userId,
      isDeactivatedBy,
    );
  }

  @Post('forget-password')
  async forgetPassword(@Body() forgetPasswordDto: ForgetPasswordDto) {
    return this.adminUserService.forgetPassword(forgetPasswordDto);
  }

  // @MessagePattern('get-or-create-user')
  // async getOrCreateUser(addNewUserDto: GetORCreateUserDto) {
  //   return this.adminUserService.getOrCreateUser(addNewUserDto);
  // }
}
