import { IsString, IsNotEmpty } from 'class-validator';
import { Transform } from 'class-transformer';

export class ContactDto {
  @IsNotEmpty()
  @IsString()
  firstName: string;

  @IsNotEmpty()
  @IsString()
  lastName: string;

  @IsNotEmpty()
  @IsString()
  @Transform(({ value }) => (value ? value?.toLowerCase() : value))
  email: string;

  @IsNotEmpty()
  @IsString()
  phone: string;

  @IsNotEmpty()
  @IsString()
  message: string;
}
