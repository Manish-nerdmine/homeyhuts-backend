import { VerificationStatusType } from '@app/common';
import { IsEnum, IsNotEmpty, IsString } from 'class-validator';

export class UpdateUserVerifiedDto {
  @IsString()
  @IsNotEmpty()
  @IsEnum(VerificationStatusType)
  verificationStatus: string;
}
