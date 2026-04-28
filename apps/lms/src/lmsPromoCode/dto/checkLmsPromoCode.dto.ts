import { IsNotEmpty, IsString } from 'class-validator';

export class CheckLmsPromoCodeDto {
  @IsString()
  @IsNotEmpty()
  code: string;
}
