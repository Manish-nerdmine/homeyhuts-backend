import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateAadharSubmitDto {
  @IsString()
  @IsNotEmpty()
  clientId: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(6)
  @MaxLength(6)
  otp: string;
}
