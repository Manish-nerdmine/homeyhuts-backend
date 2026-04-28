import { IsOptional, IsString, IsEmail, Matches } from 'class-validator';
import { Transform } from 'class-transformer';
import { IsCountryCode } from '@app/common';

export class LoginWithOtpDto {
  @IsString()
  @IsOptional()
  @IsEmail()
  @Transform(({ value }) => (value ? value?.toLowerCase() : value))
  email?: string;

  @IsString()
  @IsOptional()
  @Matches(/^\+?[1-9]\d{9,14}$/, { message: 'Invalid phone number.' })
  phone?: string;

  @IsString()
  @IsOptional()
  @IsCountryCode()
  countryCode?: string;

  @IsString()
  @IsOptional()
  redirectUrl?: string;
}
