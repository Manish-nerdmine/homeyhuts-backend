import { IsNotEmpty, IsString } from 'class-validator';

export class CheckPromoCodeDto {
  @IsString()
  @IsNotEmpty()
  code: string;
}
