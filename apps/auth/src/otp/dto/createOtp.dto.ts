import { OtpType } from '@app/common';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsMobilePhone,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

export class CreateOtpDto {
  @IsString()
  @IsOptional()
  @IsMobilePhone()
  @MinLength(10)
  @MaxLength(10)
  phone?: string;

  @IsEnum(OtpType)
  @IsNotEmpty()
  type: OtpType;

  @ValidateIf(
    (o) =>
      o.type === OtpType.BookingCancelled || o.type === OtpType.Login || o.type === OtpType.Signup,
  )
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (value ? value?.toLowerCase() : value))
  email?: string;

  @IsBoolean()
  @IsOptional()
  isEmailOrPhone?: boolean;

  @IsString()
  @IsOptional()
  countryCode?: string;
}
