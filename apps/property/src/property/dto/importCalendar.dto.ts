import { IsString, IsEnum } from 'class-validator';

export class ExternalCalendarDto {
  @IsEnum(['BOOKING.COM', 'AIRBNB', 'MMT', 'AGODA'])
  platform: 'BOOKING.COM' | 'AIRBNB' | 'MMT' | 'AGODA';

  @IsString()
  url: string;
}

export class ImportExternalCalendarsDto {
  @IsString()
  propertySerialId: string;

  externalUrls: ExternalCalendarDto[];
}
