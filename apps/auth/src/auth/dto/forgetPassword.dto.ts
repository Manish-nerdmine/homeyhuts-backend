import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString } from 'class-validator';

export class ForgetPasswordDto {
  @IsString()
  @IsNotEmpty()
  @Transform(({ value }) => (value ? value?.toLowerCase() : value))
  email: string;
}
