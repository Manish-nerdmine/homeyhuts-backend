import { IsOptional, IsString } from 'class-validator';

export class GetSubscriptionAmountDto {
  @IsString()
  @IsOptional()
  promoCode?: string;
}
