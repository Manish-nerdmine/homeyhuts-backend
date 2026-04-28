import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateAadharVerificationDto {
  @IsString()
  @IsNotEmpty()
  @MinLength(12)
  @MaxLength(12)
  aadharNumber: string;
}
