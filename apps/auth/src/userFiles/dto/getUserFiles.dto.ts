import { UserFileType } from '@app/common/models/userFiles.schema';
import { IsEnum, IsNotEmpty, IsString } from 'class-validator';
import { Types } from 'mongoose';

export class GetUserFileDto {
  @IsString()
  @IsNotEmpty()
  userId: Types.ObjectId;

  @IsEnum(UserFileType)
  @IsNotEmpty()
  type: UserFileType;
}
