import { IsNotEmpty, IsString, IsStrongPassword } from 'class-validator';

export class ChangePasswordDto {
  @IsString()
  @IsStrongPassword()
  @IsNotEmpty()
  oldPassword: string;

  @IsString()
  @IsStrongPassword()
  @IsNotEmpty()
  newPassword: string;
}
