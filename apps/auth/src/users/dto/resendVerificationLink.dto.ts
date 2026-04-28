import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty } from 'class-validator';

export class ResendVerificationLinkDto {
  @IsEmail()
  @IsNotEmpty()
  @Transform(({ value }) => (value ? value?.toLowerCase() : value))
  email: string;
}
