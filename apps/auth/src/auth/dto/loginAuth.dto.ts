import { Transform } from 'class-transformer';
import { IsNotEmpty, IsEmail, IsOptional, IsString } from 'class-validator';
export class LoginAuthDto {
  @IsEmail()
  @Transform(({ value }) => (value ? value?.toLowerCase() : value))
  email: string;

  @IsNotEmpty()
  password: string;

  @IsString()
  @IsOptional()
  redirectUrl?: string;
}
