import { SignupType } from '@app/common';
import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, IsOptional, ValidateIf, IsEnum, IsMobilePhone } from 'class-validator';


export class CreateGuestUserDto {
  @IsNotEmpty()
  @IsString()
  firstName: string;

  @IsOptional()
  @IsString()
  lastName?: string;

  @IsOptional()
  @IsEmail()
  @Transform(({ value }) => (value ? value?.toLowerCase() : value))
  email?: string;

  @IsOptional()
  @IsString()
  countryCode?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @ValidateIf(
    (o) => o.type === SignupType?.SIGNUPWITHPHONE || o.type === SignupType?.SIGNUPWITHEMAIL,
  )
  @IsNotEmpty()
  otp?: string;

  @IsEnum(SignupType)
  @IsNotEmpty()
  type: SignupType;

  @IsString()
  @IsOptional()
  referralCode?: string;

  @IsString()
  @IsOptional()
  redirectUrl?: string;
}

export class GetORCreateUserDto {
  @IsString()
  @IsNotEmpty()
  firstName: string;

  @IsString()
  @IsNotEmpty()
  lastName: string;

  @IsString()
  @IsNotEmpty()
  countryCode: string;

  @IsString()
  @IsNotEmpty()
  @IsMobilePhone()
  phone: string;

  @IsEmail()
  @Transform(({ value }) => (value ? value?.toLowerCase() : value))
  @IsNotEmpty()
  email: string;
}
