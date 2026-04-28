import { ApiTags } from '@nestjs/swagger';
import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AdminAuthGuard, PasscodeAuthGuard, Permissions } from '@app/common';

import { GetRoleListDto } from './dto/getRoleList.dto';
import { UserSubTypeService } from './userSubType.service';

@ApiTags('User Sub Type')
@Controller('userSubType')
export class UserSubTypeAdminController {
  constructor(private readonly userSubTypeService: UserSubTypeService) {}

  @Get()
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  @Permissions('userSubType:read')
  async findAll(@Query() getRoleListDto: GetRoleListDto) {
    return await this.userSubTypeService.findAll(getRoleListDto);
  }
}
