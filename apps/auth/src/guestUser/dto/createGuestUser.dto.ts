import { IsMongoId, IsNotEmpty, IsString } from 'class-validator';
import { Types } from 'mongoose';

export class CreateGuestUserDto {
  @IsMongoId()
  @IsNotEmpty()
  user: Types.ObjectId;

  @IsString()
  @IsNotEmpty()
  guestReferralCode: string;
}
