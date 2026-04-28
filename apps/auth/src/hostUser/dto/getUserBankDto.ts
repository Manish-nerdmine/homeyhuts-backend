import { IsNotEmpty, IsString } from 'class-validator';
import { Types } from 'mongoose';
export class GetUserIdDto {
  @IsString()
  @IsNotEmpty()
  _id: Types.ObjectId;
}
