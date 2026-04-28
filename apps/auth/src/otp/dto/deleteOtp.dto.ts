import { OtpType } from '@app/common';
import { IsEnum, IsNotEmpty, IsString } from 'class-validator';

export class DeleteOtpDto {
  @IsString()
  @IsNotEmpty()
  phone: string;

  @IsEnum(OtpType)
  @IsNotEmpty()
  type: OtpType;
}
