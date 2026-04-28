import {
  IsEnum,
  IsNotEmpty,
  IsNotEmptyObject,
  IsObject,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';

import { Type } from 'class-transformer';
import { PreferredLanguages } from '@app/common';

class SubscriptionContactDetail {
  firstName: string;
  lastName: string;
  countryCode: string;
  phone: string;
  email: string;
}

export class CreateSubscriptionDto {
  @IsNotEmptyObject()
  @IsObject()
  @Type(() => SubscriptionContactDetail)
  @ValidateNested()
  contactDetail: SubscriptionContactDetail;

  @IsEnum(PreferredLanguages)
  @IsNotEmpty()
  preferredLanguage: PreferredLanguages;

  @IsString()
  @IsOptional()
  promoCode?: string;
}
