import { IsNotEmpty, IsString } from 'class-validator';

export class UserProfileImageDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsNotEmpty()
  fileUrl: string;

  @IsString()
  @IsNotEmpty()
  extension: string;
}
