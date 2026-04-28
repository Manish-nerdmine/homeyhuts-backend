import { IsNotEmpty, IsString } from 'class-validator';

export class CreateOtpVerifyDto {
  @IsNotEmpty()
  @IsString()
  otp: string;
}
