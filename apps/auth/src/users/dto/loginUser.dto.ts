import { IsNotEmpty, IsString } from 'class-validator';
export class LoginDto {
  @IsString()
  @IsNotEmpty()
  emailOrPhoneNumber: string;

  @IsNotEmpty()
  @IsString()
  password: string;
}
