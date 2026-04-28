import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { Types } from 'mongoose';
export class UserPhoneNumberDto {
  @IsString()
  @IsNotEmpty()
  _id: Types.ObjectId;

  @IsNotEmpty()
  @IsString()
  phone: string;

  @IsNotEmpty()
  @IsString()
  countryCode: string;

  @IsOptional()
  @IsString()
  otp?: string;
}
