import { IsDate, IsNumber, IsString } from 'class-validator';

export class ExtendLiveSupportDate {
  @IsNumber()
  subscriptionId: number;

  @IsString()
  toDate: string;
}

export class PreferredLanguage {
  @IsNumber()
  subscriptionId: number;

  @IsString()
  preferredLanguage: string;
}
