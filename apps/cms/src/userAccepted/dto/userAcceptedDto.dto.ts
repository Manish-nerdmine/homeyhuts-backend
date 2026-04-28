import { IsString, IsNotEmpty, IsMongoId, IsBoolean, IsOptional } from 'class-validator';
import { Types } from 'mongoose';

export class UserAcceptedDto {
  @IsOptional()
  @IsBoolean()
  isAgreed: boolean;

  @IsNotEmpty()
  @IsString()
  @IsMongoId()
  userAgreementId: Types.ObjectId;

  @IsNotEmpty()
  @IsString()
  @IsMongoId()
  userId: Types.ObjectId;
}
