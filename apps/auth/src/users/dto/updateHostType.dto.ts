import { IsNotEmpty, IsString } from 'class-validator';
import { Types } from 'mongoose';

export class UpdateUserRoleDto {
  @IsString()
  @IsNotEmpty()
  userType: Types.ObjectId;

  @IsString()
  @IsNotEmpty()
  userSubType: Types.ObjectId;

  @IsString()
  @IsNotEmpty()
  _id: Types.ObjectId;
}
