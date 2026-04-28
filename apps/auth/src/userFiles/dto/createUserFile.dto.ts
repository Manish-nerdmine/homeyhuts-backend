import { UserFileType } from '@app/common/models/userFiles.schema';
import { IsEnum, IsMongoId, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { Types } from 'mongoose';

export class CreateUserFileDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsEnum(UserFileType)
  @IsNotEmpty()
  type: UserFileType;

  @IsString()
  @IsNotEmpty()
  fileUrl: string;

  @IsString()
  @IsOptional()
  extension?: string;

  @IsString()
  @IsMongoId()
  @IsNotEmpty()
  user: Types.ObjectId;
}
