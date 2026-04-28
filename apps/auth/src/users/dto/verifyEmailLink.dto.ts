import { IsNotEmpty, IsString } from 'class-validator';

export class VerifyEmailLinkDto {
  @IsString()
  @IsNotEmpty()
  email: string;

  @IsString()
  @IsNotEmpty()
  otp: string;
}
