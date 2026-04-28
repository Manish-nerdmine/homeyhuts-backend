import { OtpType } from '@app/common';
import { IsEnum, IsNotEmpty, IsString } from 'class-validator';

export class NotifySMSDto {
  @IsNotEmpty()
  @IsString()
  phone: string;

  @IsNotEmpty()
  @IsString()
  otp: string;

  @IsEnum(OtpType)
  @IsNotEmpty()
  type: OtpType;
}
