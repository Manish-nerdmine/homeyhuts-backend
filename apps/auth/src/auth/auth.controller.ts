import { Controller, Post, UseGuards, Body } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { Throttle } from '@nestjs/throttler';
import { ApiBody, ApiTags } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { PasscodeAuthGuard } from '../lib/guards/passcodeAuth.guard';
import {
  ForgetPasswordDto,
  ResetPasswordDto,
  LoginAuthDto,
  LoginWithOtpDto,
  VerifyLoginOtpDto,
} from './dto';

@ApiTags('Auth')
@Controller('')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @ApiBody({ type: LoginAuthDto })
  @Post('login')
  async login(@Body() loginAuthDto: LoginAuthDto) {
    return await this.authService.login(loginAuthDto);
  }

  @ApiBody({ type: LoginAuthDto })
  @Post('admin-login')
  async adminLogin(@Body() loginAuthDto: LoginAuthDto) {
    return await this.authService.adminlogin(loginAuthDto);
  }

  @UseGuards(PasscodeAuthGuard)
  @MessagePattern('authenticate')
  async authenticate(@Payload() data: any) {
    return data.user;
  }

  @Post('login-with-otp')
  // @Throttle({ default: { limit: 10, ttl: 600000 } })
  async loginWithOtp(@Body() loginWithOtpDto: LoginWithOtpDto) {
    return this.authService.loginWithOtp(loginWithOtpDto);
  }

  @ApiBody({ type: VerifyLoginOtpDto })
  @Post('verify-login-otp')
  async verifyLoginOtp(@Body() verifyOtpDto: VerifyLoginOtpDto) {
    return this.authService.verifyLoginOtp(verifyOtpDto);
  }

  @Post('forget-password')
  async forgetPassword(@Body() forgetPasswordDto: ForgetPasswordDto) {
    return this.authService.forgetPassword(forgetPasswordDto);
  }

  @Post('reset-password')
  async resetPassword(@Body() resetPasswordDto: ResetPasswordDto) {
    return this.authService.resetPassword(resetPasswordDto);
  }
}
