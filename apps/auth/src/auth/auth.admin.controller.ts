import { ApiTags } from '@nestjs/swagger';
import { AdminAuthGuard, Permissions } from '@app/common';
import { Controller, Post, UseGuards, Body } from '@nestjs/common';

import { AuthService } from './auth.service';
import { PasscodeAuthGuard } from '../lib/guards/passcodeAuth.guard';
import { ChangePasswordDto } from './dto';

@ApiTags('Auth')
@Controller('')
export class AuthAdminController {
  constructor(private readonly authService: AuthService) {}

  @Post('change-password')
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  @Permissions('changePassword:update')
  async changePassword(@Body() changePasswordDto: ChangePasswordDto) {
    return this.authService.changePassword(changePasswordDto);
  }
}
