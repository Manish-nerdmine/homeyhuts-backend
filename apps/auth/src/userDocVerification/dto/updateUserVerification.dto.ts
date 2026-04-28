import { VerificationStatusType } from '@app/common';
import { IsEnum, IsMongoId, IsNotEmpty, IsString, ValidateIf } from 'class-validator';
import { Types } from 'mongoose';

export class UpdateUserVerificationDto {
  @IsString()
  @IsMongoId()
  @IsNotEmpty()
  userId: Types.ObjectId;

  @IsEnum(VerificationStatusType)
  @IsNotEmpty()
  status: VerificationStatusType;

  @ValidateIf((o) => o.status == VerificationStatusType?.PENDING)
  @IsString()
  @IsNotEmpty()
  declinedReason?: string;
}
