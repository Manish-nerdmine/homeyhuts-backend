import { IsString, IsNotEmpty, MaxLength, MinLength } from 'class-validator';

export class createTripHighlight {
  @IsNotEmpty()
  @IsString()
  @MaxLength(50)
  name: string;

  @IsNotEmpty()
  @IsString()
  @MaxLength(15)
  @MinLength(3)
  code: string;
}
