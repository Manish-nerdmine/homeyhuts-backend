import { IsMongoId, IsNotEmpty } from 'class-validator';
import { Types } from 'mongoose';

export class CreateGuestReferredDto {
  @IsMongoId()
  @IsNotEmpty()
  user: Types.ObjectId;

  @IsMongoId()
  @IsNotEmpty()
  referredUser: Types.ObjectId;
}
