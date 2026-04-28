import { Type } from 'class-transformer';
import { IsArray, IsNotEmpty, IsOptional, IsString, ValidateNested } from 'class-validator';
import { Types } from 'mongoose';

export class UserDocVerificationFileDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsNotEmpty()
  fileUrl: string;

  @IsString()
  @IsOptional()
  extension?: string;
}

export class CreateUserDocVerificationFileDto {
  @IsString()
  @IsOptional()
  userId?: Types.ObjectId;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UserDocVerificationFileDto)
  files: UserDocVerificationFileDto[];
}
