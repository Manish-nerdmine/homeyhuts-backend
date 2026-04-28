import { IsNotEmpty, IsString, IsOptional, IsEmail, IsEnum } from 'class-validator';
import { Transform } from 'class-transformer';
import { OtpType } from '@app/common';

export class VerifyOtpDto {
  @IsString()
  @IsOptional()
  phone?: string;

  @IsString()
  @IsOptional()
  @IsEmail()
  @Transform(({ value }) => (value ? value?.toLowerCase() : value))
  email?: string;

  @IsString()
  @IsNotEmpty()
  otp: string;

  @IsEnum(OtpType)
  @IsNotEmpty()
  type: OtpType;
}
