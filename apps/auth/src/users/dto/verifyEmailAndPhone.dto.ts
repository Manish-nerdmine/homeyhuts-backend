import { IsMongoId, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { Types } from 'mongoose';

export class VerifyEmailAndPhone {
  @IsString()
  @IsNotEmpty()
  @IsMongoId()
  _id: Types.ObjectId;

  @IsString()
  @IsOptional()
  isEmailVerified?: boolean;

  @IsString()
  @IsOptional()
  isPhoneVerified?: boolean;
}
