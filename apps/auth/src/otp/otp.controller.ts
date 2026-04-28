import { Body, Controller, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { OtpService } from './otp.service';
import { CreateOtpDto, VerifyOtpDto } from './dto';
import { MessagePattern } from '@nestjs/microservices';

@ApiTags('Otp')
@Controller('otp')
export class OtpController {
  constructor(private readonly otpService: OtpService) {}

  @Post('create-otp')
  @Throttle({ default: { limit: 250, ttl: 60000 } })
  async createOtp(@Body() createOtpDto: CreateOtpDto) {
    return this.otpService.create(createOtpDto);
  }

  @Post('verify-otp')
  async verifyOtp(@Body() verifyOtpDto: VerifyOtpDto) {
    return this.otpService.verifyOtp(verifyOtpDto);
  }

  @MessagePattern('send-otp')
  async sendOtp(@Body() createOtpDto: CreateOtpDto) {
    return this.otpService.create(createOtpDto);
  }

}
