import { IsMongoId, IsNotEmpty, IsString, IsOptional, IsBoolean } from 'class-validator';
import { Types } from 'mongoose';

export class ChangeUserRoleDto {
  @IsString()
  @IsNotEmpty()
  @IsMongoId()
  _id: Types.ObjectId;

  @IsString()
  @IsNotEmpty()
  @IsMongoId()
  userSubTypeId: Types.ObjectId;

  @IsBoolean()
  @IsOptional()
  isServiceProvider?: boolean;
}
