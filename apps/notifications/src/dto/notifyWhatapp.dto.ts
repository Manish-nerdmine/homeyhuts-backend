import { IsNotEmpty, IsObject } from 'class-validator';

export class NotifyWhatsappDto {
  @IsNotEmpty()
  @IsObject()
  data: object;
}
