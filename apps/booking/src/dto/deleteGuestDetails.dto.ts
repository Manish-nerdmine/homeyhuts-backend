import { IsNotEmpty, IsString } from 'class-validator';
import { Types } from 'mongoose';
export class DeleteGuestDetails {
  @IsString()
  @IsNotEmpty()
  _id: Types.ObjectId;

  @IsString()
  @IsNotEmpty()
  guestId: Types.ObjectId;
}
