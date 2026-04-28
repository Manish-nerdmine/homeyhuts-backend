import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { Transform } from 'class-transformer';


export class VerifyLoginOtpDto {
  @IsString()
  @IsOptional()
  phone?: string;

  @IsString()
  @IsOptional()
  @Transform(({ value }) => (value ? value?.toLowerCase() : value))
  email?: string;

  @IsString()
  @IsNotEmpty()
  otp: string;
}
